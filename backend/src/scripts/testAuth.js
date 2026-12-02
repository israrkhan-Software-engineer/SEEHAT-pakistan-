require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const http = require('http');
const app = require('../app');
const AuditLog = require('../models/AuditLog');
const { loginWithOptional2FA } = require('./testAuthHelper');

const PORT = 5055;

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

const runTestSuite = async () => {
  console.log('====================================================');
  console.log('SEEHAT Pakistan - Complete Mod-01 Verification Suite');
  console.log('Testing SRS FR-01, FR-02 (Full) & SDS ALG-01');
  console.log('====================================================\n');

  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/seehat_pakistan');
  const server = app.listen(PORT);

  let passedCount = 0;
  let failedCount = 0;

  const test = async (name, fn) => {
    try {
      await fn();
      console.log(`[PASS] ${name}`);
      passedCount++;
    } catch (error) {
      console.error(`[FAIL] ${name}`);
      console.error(`       Error: ${error.message}`);
      failedCount++;
    }
  };

  let adminToken = '';
  let restoreAdmin2FA = async () => {};
  let receptionistToken = '';
  let createdUserId = '';
  const testUsername = `rec_${Date.now().toString().slice(-6)}`;

  await test('Health Check Endpoint (GET /api/health)', async () => {
    const res = await runRequest({ hostname: 'localhost', port: PORT, path: '/api/health', method: 'GET' });
    if (res.status !== 200 || res.body.status !== 'UP') throw new Error(`Got ${res.status}`);
  });

  await test('TC-01: Valid Staff Login (POST /api/auth/login with 2FA)', async () => {
    const { res, restore } = await loginWithOptional2FA(runRequest, PORT, {
      identifier: 'admin',
      password: 'Admin@12345',
      expectedRole: 'administrator',
    });
    restoreAdmin2FA = restore;
    if (res.status !== 200 || !res.body.token || res.body.user.role !== 'administrator') {
      throw new Error(`Unexpected response: ${res.status} (${JSON.stringify(res.body)})`);
    }
    adminToken = res.body.token;
  });

  await test('TC-02A: Login Rejection on Wrong Password', async () => {
    const res = await runRequest(
      { hostname: 'localhost', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
      { username: 'admin', password: 'WrongPassword999!' }
    );
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await test('TC-02B: Login Rejection on Non-Existent User', async () => {
    const res = await runRequest(
      { hostname: 'localhost', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
      { username: 'ghost_staff_user', password: 'Password@123' }
    );
    if (res.status !== 401) throw new Error(`Expected 401, got ${res.status}`);
  });

  await test('FR-02: Admin Registers New Staff Account', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/auth/register-staff', method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      {
        username: testUsername,
        fullName: 'Receptionist Fatima',
        email: `${testUsername}@seehat.gov.pk`,
        password: 'Password@12345',
        roleName: 'receptionist',
        department: 'Front-Desk OPD',
      }
    );
    if (res.status !== 201) throw new Error(`Expected 201, got ${res.status}`);
    createdUserId = res.body.user.id;

    const loginRes = await runRequest(
      { hostname: 'localhost', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
      { username: testUsername, password: 'Password@12345' }
    );
    if (loginRes.status !== 200) throw new Error('New staff login failed');
    receptionistToken = loginRes.body.token;
  });

  await test('TC-03: RBAC - Non-Admin Blocked from Admin Routes (HTTP 403)', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/auth/users', method: 'GET',
        headers: { Authorization: `Bearer ${receptionistToken}` },
      }
    );
    if (res.status !== 403) throw new Error(`Expected 403, got ${res.status}`);
  });

  await test('FR-02: Admin Lists All Staff Accounts (GET /api/auth/users)', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/auth/users', method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` },
      }
    );
    if (res.status !== 200 || !Array.isArray(res.body.users) || res.body.users.length < 2) {
      throw new Error(`Expected users array, got ${res.status}`);
    }
  });

  await test('FR-02: Admin Updates Staff Details (PUT /api/auth/users/:id)', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: `/api/auth/users/${createdUserId}`, method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      { fullName: 'Fatima Zahra', department: 'OPD Reception' }
    );
    if (res.status !== 200 || res.body.user.fullName !== 'Fatima Zahra') {
      throw new Error(`Update failed: ${res.status}`);
    }
  });

  await test('FR-02: Admin Disables Account & Disabled Account Cannot Login', async () => {
    const disableRes = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: `/api/auth/users/${createdUserId}/status`, method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      { accountStatus: 'inactive' }
    );
    if (disableRes.status !== 200) throw new Error(`Disable failed: ${disableRes.status}`);

    const loginRes = await runRequest(
      { hostname: 'localhost', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
      { username: testUsername, password: 'Password@12345' }
    );
    if (loginRes.status !== 403) throw new Error(`Expected 403 for disabled user, got ${loginRes.status}`);

    // Re-enable for subsequent tests
    await runRequest(
      {
        hostname: 'localhost', port: PORT, path: `/api/auth/users/${createdUserId}/status`, method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      { accountStatus: 'active' }
    );
  });

  await test('FR-02: Admin Resets Staff Password & Staff Logs In with New Password', async () => {
    const resetRes = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: `/api/auth/users/${createdUserId}/reset-password`, method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      { newPassword: 'ResetPassword@99' }
    );
    if (resetRes.status !== 200) throw new Error(`Reset failed: ${resetRes.status}`);

    const loginRes = await runRequest(
      { hostname: 'localhost', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
      { username: testUsername, password: 'ResetPassword@99' }
    );
    if (loginRes.status !== 200) throw new Error(`Login with reset password failed: ${loginRes.status}`);
    receptionistToken = loginRes.body.token;
  });

  await test('FR-01/FR-02: Staff Changes Own Password (PATCH /api/auth/change-password)', async () => {
    const changeRes = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/auth/change-password', method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${receptionistToken}` },
      },
      { currentPassword: 'ResetPassword@99', newPassword: 'MyNewPassword@2026' }
    );
    if (changeRes.status !== 200) throw new Error(`Change password failed: ${changeRes.status}`);
  });

  await test('FR-02: Admin Retrieves Security Audit Logs (GET /api/auth/audit-logs)', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/auth/audit-logs?limit=20', method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` },
      }
    );
    if (res.status !== 200 || !Array.isArray(res.body.logs) || res.body.logs.length === 0) {
      throw new Error(`Audit logs fetch failed: ${res.status}`);
    }
  });

  await restoreAdmin2FA();

  console.log('\n====================================================');
  console.log(`Test Execution Finished: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('====================================================\n');

  server.close();
  await mongoose.disconnect();
  process.exit(failedCount > 0 ? 1 : 0);
};

runTestSuite();
