require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const http = require('http');
const { generateSync } = require('otplib');
const app = require('../app');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { loginWithOptional2FA } = require('./testAuthHelper');

const PORT = 5059;

const runRequest = (options, postData = null) => {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, raw: data });
        }
      });
    });
    req.on('error', (err) => reject(err));
    if (postData) req.write(JSON.stringify(postData));
    req.end();
  });
};

const runSuite = async () => {
  console.log('====================================================');
  console.log('SEEHAT Pakistan - Role-Based Login Portal & 2FA Suite');
  console.log('Testing 5 Role Portals, Google Authenticator 2FA,');
  console.log('Role Mismatches, Inactive Accounts, & Security Audits');
  console.log('====================================================\n');

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/seehat_pakistan');
  const server = app.listen(PORT);

  let passed = 0;
  let failed = 0;
  let restoreAdmin2FA = async () => {};

  const test = async (name, fn) => {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`[FAIL] ${name}`);
      console.error(`       Error: ${err.message}`);
      failed++;
    }
  };

  try {
    let superAdminToken = '';
    const stamp = Date.now().toString().slice(-5);
    const createdAdminUsername = `adm_2fa_${stamp}`;
    let createdAdminSecret = '';
    let createdAdminToken = '';
    let inactiveUserId = '';
    const inactiveUsername = `doc_inact_${stamp}`;

    await test('1. All 5 Standard Role Portals Authenticate via Expected Role (Username & Email)', async () => {
      // Admin via helper (supports TOTP 2FA)
      const adminAuth = await loginWithOptional2FA(runRequest, PORT, {
        identifier: 'admin@seehat.gov.pk',
        password: 'Admin@12345',
        expectedRole: 'administrator',
      });
      restoreAdmin2FA = adminAuth.restore;
      if (adminAuth.res.status !== 200 || !adminAuth.res.body.token || adminAuth.res.body.user.role !== 'administrator') {
        throw new Error(`Admin portal login failed: ${JSON.stringify(adminAuth.res.body)}`);
      }
      superAdminToken = adminAuth.res.body.token;

      const standardRoles = [
        { identifier: 'israr.khan@seehat.gov.pk', password: 'Password@12345', expectedRole: 'doctor' },
        { identifier: 'receptionist', password: 'Password@12345', expectedRole: 'receptionist' },
        { identifier: 'lab_technician', password: 'Password@12345', expectedRole: 'lab_technician' },
        { identifier: 'ayesha.malik@seehat.gov.pk', password: 'Password@12345', expectedRole: 'pharmacist' },
      ];

      for (const acc of standardRoles) {
        const res = await runRequest(
          { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
          acc
        );
        if (res.status !== 200 || !res.body.token || res.body.user.role !== acc.expectedRole) {
          throw new Error(`Login failed for ${acc.identifier} (${acc.expectedRole}): ${JSON.stringify(res.body)}`);
        }
      }
    });

    await test('2. Administrator 2FA Enrollment, Wrong OTP Rejection (401), Setup Token Isolation & Valid TOTP Login', async () => {
      // Provision a fresh admin with 2FA disabled initially
      const regRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/auth/register-staff', method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        },
        {
          username: createdAdminUsername,
          fullName: '2FA Verification Admin',
          email: `${createdAdminUsername}@seehat.gov.pk`,
          password: 'Password@12345',
          roleName: 'administrator',
          customPermissions: ['manage_users', 'view_audit_logs'],
          department: 'Administration',
        }
      );
      if (regRes.status !== 201) throw new Error(`Admin provisioning failed: ${JSON.stringify(regRes.body)}`);

      // Step A: Login without OTP -> Must NOT issue session JWT; returns QR & setupToken
      const step1 = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { identifier: createdAdminUsername, password: 'Password@12345', expectedRole: 'administrator' }
      );
      if (!step1.body.requiresTwoFactorSetup || !step1.body.setupToken || !step1.body.qrCodeDataUrl || step1.body.token) {
        throw new Error(`Expected 2FA setup challenge without session token, got: ${JSON.stringify(step1.body)}`);
      }
      createdAdminSecret = step1.body.manualSecret;

      // Step B: Verify setupToken CANNOT be used to call protected API endpoints
      const bypassAttempt = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/users', method: 'GET', headers: { Authorization: `Bearer ${step1.body.setupToken}` } }
      );
      if (bypassAttempt.status !== 401) {
        throw new Error(`Expected 401 when using setupToken as Bearer auth, got ${bypassAttempt.status}`);
      }

      // Step C: Wrong 6-digit OTP during setup -> HTTP 401
      const wrongSetup = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/2fa/verify-setup', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { setupToken: step1.body.setupToken, otp: '000000' }
      );
      if (wrongSetup.status !== 401) {
        throw new Error(`Expected 401 on wrong setup OTP, got ${wrongSetup.status}`);
      }

      // Step D: Valid TOTP OTP during setup -> HTTP 200 + JWT
      const validSetupOtp = generateSync({ secret: createdAdminSecret });
      const goodSetup = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/2fa/verify-setup', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { setupToken: step1.body.setupToken, otp: validSetupOtp }
      );
      if (goodSetup.status !== 200 || !goodSetup.body.token || !goodSetup.body.user.twoFactorEnabled) {
        throw new Error(`Expected 200 and enabled 2FA on valid setup OTP, got ${JSON.stringify(goodSetup.body)}`);
      }

      // Step E: Subsequent login WITHOUT OTP -> HTTP 401 OTP_REQUIRED
      const noOtpLogin = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { identifier: `${createdAdminUsername}@seehat.gov.pk`, password: 'Password@12345', expectedRole: 'administrator' }
      );
      if (noOtpLogin.status !== 401 || noOtpLogin.body.token) {
        throw new Error(`Expected 401 when OTP omitted for enrolled admin, got ${noOtpLogin.status}`);
      }

      // Step F: Subsequent login with WRONG OTP -> HTTP 401 INVALID_OTP
      const wrongOtpLogin = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { identifier: createdAdminUsername, password: 'Password@12345', expectedRole: 'administrator', otp: '111222' }
      );
      if (wrongOtpLogin.status !== 401 || wrongOtpLogin.body.token) {
        throw new Error(`Expected 401 on wrong admin OTP, got ${wrongOtpLogin.status}`);
      }

      // Step G: Subsequent login with VALID TOTP OTP -> HTTP 200 + JWT
      const validLoginOtp = generateSync({ secret: createdAdminSecret });
      const validLogin = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { identifier: createdAdminUsername, password: 'Password@12345', expectedRole: 'administrator', otp: validLoginOtp }
      );
      if (validLogin.status !== 200 || !validLogin.body.token) {
        throw new Error(`Expected 200 on valid admin OTP login, got ${JSON.stringify(validLogin.body)}`);
      }
      createdAdminToken = validLogin.body.token;
    });

    await test('3. Role Mismatch Protection: Cross-Role Portal Logins Rejected (HTTP 403) & Audited', async () => {
      const mismatches = [
        { identifier: 'israr', password: 'Password@12345', expectedRole: 'administrator' },
        { identifier: 'receptionist', password: 'Password@12345', expectedRole: 'doctor' },
        { identifier: 'lab_technician', password: 'Password@12345', expectedRole: 'pharmacist' },
        { identifier: 'pharmacist', password: 'Password@12345', expectedRole: 'receptionist' },
        { identifier: createdAdminUsername, password: 'Password@12345', expectedRole: 'doctor' },
      ];

      for (const attempt of mismatches) {
        const res = await runRequest(
          { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
          attempt
        );
        if (res.status !== 403 || res.body.token) {
          throw new Error(`Expected 403 role mismatch for ${attempt.identifier} -> ${attempt.expectedRole}, got ${res.status}`);
        }
      }

      const mismatchAudit = await AuditLog.findOne({ action: 'ROLE_MISMATCH_LOGIN' }).sort({ timestamp: -1 });
      if (!mismatchAudit) throw new Error('Expected ROLE_MISMATCH_LOGIN audit record');
    });

    await test('4. Incorrect Credentials Rejected (HTTP 401)', async () => {
      const res = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { identifier: 'israr', password: 'WrongPassword@000', expectedRole: 'doctor' }
      );
      if (res.status !== 401 || res.body.token) {
        throw new Error(`Expected 401 on wrong password, got ${res.status}`);
      }
    });

    await test('5. Inactive Account Login Blocked (HTTP 403)', async () => {
      const regRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/auth/register-staff', method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        },
        {
          username: inactiveUsername,
          fullName: 'Inactive Portal Test Doc',
          email: `${inactiveUsername}@seehat.gov.pk`,
          password: 'Password@12345',
          roleName: 'doctor',
        }
      );
      if (regRes.status !== 201) throw new Error('Failed to create inactive test user');
      inactiveUserId = regRes.body.user.id;

      await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/auth/users/${inactiveUserId}/status`, method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        },
        { accountStatus: 'inactive' }
      );

      const loginRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { identifier: inactiveUsername, password: 'Password@12345', expectedRole: 'doctor' }
      );
      if (loginRes.status !== 403 || loginRes.body.token) {
        throw new Error(`Expected 403 for inactive account login, got ${loginRes.status}`);
      }
    });

    await test('6. Admin 2FA QR Rotation Flow (Authenticated Admin)', async () => {
      const setupRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/auth/2fa/setup', method: 'POST',
          headers: { Authorization: `Bearer ${createdAdminToken}` },
        }
      );
      if (setupRes.status !== 200 || !setupRes.body.manualSecret || !setupRes.body.qrCodeDataUrl) {
        throw new Error(`2FA setup rotation failed: ${JSON.stringify(setupRes.body)}`);
      }

      const rotatedOtp = generateSync({ secret: setupRes.body.manualSecret });
      const confirmRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/auth/2fa/confirm', method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${createdAdminToken}` },
        },
        { otp: rotatedOtp }
      );
      if (confirmRes.status !== 200 || !confirmRes.body.user?.twoFactorEnabled) {
        throw new Error(`2FA rotation confirm failed: ${JSON.stringify(confirmRes.body)}`);
      }
    });

    // Clean up temporary test users created in this suite
    await User.deleteMany({ username: { $in: [createdAdminUsername, inactiveUsername] } });
  } catch (fatal) {
    console.error('Fatal Test Error:', fatal);
    failed++;
  } finally {
    await restoreAdmin2FA();
    server.close();
    await mongoose.disconnect();

    console.log('\n====================================================');
    console.log(`Portal & 2FA Suite Finished: ${passed} Passed, ${failed} Failed`);
    console.log('====================================================');
    process.exit(failed > 0 ? 1 : 0);
  }
};

runSuite();
