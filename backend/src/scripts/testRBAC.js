require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const http = require('http');
const jwt = require('jsonwebtoken');
const app = require('../app');
const User = require('../models/User');
const Role = require('../models/Role');
const Patient = require('../models/Patient');
const AuditLog = require('../models/AuditLog');
const { loginWithOptional2FA } = require('./testAuthHelper');

const PORT = 5058;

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
  console.log('SEEHAT Pakistan - Role-Based Access Control (RBAC)');
  console.log('Comprehensive Security & Permission Verification Suite');
  console.log('Testing All 5 Roles, Guarded APIs, Self-Protection & Audits');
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

  let restoreAdmin2FA = async () => {};
  try {
    let superAdminToken = '';
    let superAdminUser = null;

    let limitedAdminToken = '';
    let limitedAdminUser = null;

    let receptionistToken = '';
    let receptionistUser = null;

    let doctorToken = '';
    let doctorUser = null;

    let labTechToken = '';
    let labTechUser = null;

    let pharmacistToken = '';
    let pharmacistUser = null;

    let testPatient = null;

    // 1. Authenticate Super Administrator
    await test('Setup: Authenticate Super Administrator', async () => {
      const { res, restore } = await loginWithOptional2FA(runRequest, PORT, {
        identifier: 'admin',
        password: 'Admin@12345',
        expectedRole: 'administrator',
      });
      restoreAdmin2FA = restore;
      if (res.status !== 200 || !res.body.token) throw new Error(`Super admin login failed: ${JSON.stringify(res.body)}`);
      superAdminToken = res.body.token;
      superAdminUser = res.body.user;
    });

    // 2. Setup: Register and authenticate users for all 5 roles
    await test('Setup: Provision and Authenticate Accounts for All 5 Roles', async () => {
      const stamp = Date.now().toString().slice(-5);
      const accounts = [
        { username: `admin_lim_${stamp}`, roleName: 'administrator', customPermissions: ['manage_users', 'view_audit_logs'], fullName: 'Limited Admin' },
        { username: `rec_rbac_${stamp}`, roleName: 'receptionist', fullName: 'Receptionist Sana' },
        { username: `doc_rbac_${stamp}`, roleName: 'doctor', fullName: 'Dr. Tariq RBAC' },
        { username: `lab_rbac_${stamp}`, roleName: 'lab_technician', fullName: 'Lab Tech Bilal' },
        { username: `pharm_rbac_${stamp}`, roleName: 'pharmacist', fullName: 'Pharmacist Ayesha' },
      ];

      for (const acc of accounts) {
        const regRes = await runRequest(
          {
            hostname: '127.0.0.1', port: PORT, path: '/api/auth/register-staff', method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
          },
          {
            username: acc.username,
            fullName: acc.fullName,
            email: `${acc.username}@seehat.gov.pk`,
            password: 'Password@12345',
            roleName: acc.roleName,
            customPermissions: acc.customPermissions,
            department: 'Testing Dept',
          }
        );
        if (regRes.status !== 201) throw new Error(`Failed to provision ${acc.username}: ${JSON.stringify(regRes.body)}`);

        let loginRes;
        if (acc.roleName === 'administrator') {
          const authOutcome = await loginWithOptional2FA(runRequest, PORT, {
            identifier: acc.username,
            password: 'Password@12345',
            expectedRole: 'administrator',
          });
          loginRes = authOutcome.res;
        } else {
          loginRes = await runRequest(
            { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
            { username: acc.username, password: 'Password@12345', expectedRole: acc.roleName }
          );
        }
        if (loginRes.status !== 200 || !loginRes.body.token) throw new Error(`Login failed for ${acc.username}: ${JSON.stringify(loginRes.body)}`);

        if (acc.roleName === 'administrator') {
          limitedAdminToken = loginRes.body.token;
          limitedAdminUser = loginRes.body.user;
        } else if (acc.roleName === 'receptionist') {
          receptionistToken = loginRes.body.token;
          receptionistUser = loginRes.body.user;
        } else if (acc.roleName === 'doctor') {
          doctorToken = loginRes.body.token;
          doctorUser = loginRes.body.user;
        } else if (acc.roleName === 'lab_technician') {
          labTechToken = loginRes.body.token;
          labTechUser = loginRes.body.user;
        } else if (acc.roleName === 'pharmacist') {
          pharmacistToken = loginRes.body.token;
          pharmacistUser = loginRes.body.user;
        }
      }
    });

    // 3. Register a test patient for record access tests
    await test('Setup: Register Patient Record for RBAC Testing', async () => {
      const uniqueDigits = String(Date.now()).slice(-7);
      const res = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/patients/register', method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${receptionistToken}` },
        },
        {
          identificationType: 'CNIC',
          cnic: `35202-${uniqueDigits}-9`,
          fullName: 'Khadija Bibi',
          gender: 'Female',
          age: 40,
          contactNumber: '0301-5554433',
        }
      );
      if (res.status !== 201) throw new Error(`Patient setup failed: ${JSON.stringify(res.body)}`);
      testPatient = res.body.patient;
    });

    // 4. Requirement 3: Admin is NOT given automatic full access; limited admin is blocked from clinical/front-desk
    await test('Req 3: Limited Admin is BLOCKED (HTTP 403) from unauthorized Front-Desk & EHR APIs', async () => {
      // 4a. Attempt patient registration without register_patient permission
      const patRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/patients/register', method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${limitedAdminToken}` },
        },
        {
          identificationType: 'CNIC',
          cnic: `35202-${String(Date.now()).slice(-7)}-1`,
          fullName: 'Unauthorized Attempt',
          gender: 'Male',
          contactNumber: '0300-1112233',
        }
      );
      if (patRes.status !== 403) {
        throw new Error(`Expected HTTP 403 for limited admin registering patient, got ${patRes.status}`);
      }

      // 4b. Attempt clinical summary update without update_ehr_summary permission
      const ehrRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}/summary`, method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${limitedAdminToken}` },
        },
        { allergies: ['Unauthorized Allergy'] }
      );
      if (ehrRes.status !== 403) {
        throw new Error(`Expected HTTP 403 for limited admin updating EHR summary, got ${ehrRes.status}`);
      }
    });

    // 5. Receptionist RBAC: Front-Desk permitted; Staff management and clinical editing blocked
    await test('Receptionist: Authorized for Registration, BLOCKED (HTTP 403) from Staff Admin & EHR Editing', async () => {
      // 5a. Blocked from Staff Management (/api/auth/users)
      const userRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/users', method: 'GET', headers: { Authorization: `Bearer ${receptionistToken}` } }
      );
      if (userRes.status !== 403) throw new Error(`Expected 403 for receptionist listing staff, got ${userRes.status}`);

      // 5b. Blocked from Audit Logs
      const auditRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/audit-logs', method: 'GET', headers: { Authorization: `Bearer ${receptionistToken}` } }
      );
      if (auditRes.status !== 403) throw new Error(`Expected 403 for receptionist viewing audit logs, got ${auditRes.status}`);

      // 5c. Blocked from Adding Clinical EHR Entry
      const entryRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}/entries`, method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${receptionistToken}` },
        },
        { entryType: 'Diagnosis', title: 'Unauthorized Diagnosis Entry' }
      );
      if (entryRes.status !== 403) throw new Error(`Expected 403 for receptionist adding medical entry, got ${entryRes.status}`);
    });

    // 6. Doctor RBAC: Mod-03 authorized; Mod-02 and Staff admin strictly BLOCKED (HTTP 403)
    await test('Doctor: Authorized for Mod-03 EHR & Timeline, BLOCKED (HTTP 403) from Mod-02 Front-Desk & Staff Admin', async () => {
      // 6a. Blocked from Staff Registration (Mod-01)
      const regRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/auth/register-staff', method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorToken}` },
        },
        { username: 'unauth_doc_created', fullName: 'Test', password: 'Password@123', roleName: 'doctor' }
      );
      if (regRes.status !== 403) throw new Error(`Expected 403 for doctor creating staff, got ${regRes.status}`);

      // 6b. Blocked from Staff Directory and Audit Logs (Mod-01)
      const usersRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/users', method: 'GET', headers: { Authorization: `Bearer ${doctorToken}` } }
      );
      if (usersRes.status !== 403) throw new Error(`Expected 403 for doctor viewing staff directory, got ${usersRes.status}`);

      // 6c. Blocked from Patient Registration (Mod-02)
      const patRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/patients/register', method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorToken}` },
        },
        { identificationType: 'CNIC', cnic: '35202-0000000-1', fullName: 'Doc Attempt', gender: 'Male', contactNumber: '0300-0000000' }
      );
      if (patRes.status !== 403) throw new Error(`Expected 403 for doctor registering patient, got ${patRes.status}`);

      // 6d. Blocked from Patient Demographic Editing (Mod-02)
      const editPatRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/patients/${testPatient._id}`, method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorToken}` },
        },
        { contactNumber: '0300-9999999' }
      );
      if (editPatRes.status !== 403) throw new Error(`Expected 403 for doctor editing patient demographics, got ${editPatRes.status}`);

      // 6e. Blocked from OPD Token Generation (Mod-02)
      const tokRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: '/api/opd/tokens', method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorToken}` },
        },
        { patientId: testPatient.sehatPatientId, department: 'General Medicine' }
      );
      if (tokRes.status !== 403) throw new Error(`Expected 403 for doctor generating OPD token, got ${tokRes.status}`);

      // 6f. Blocked from OPD Queue Management (Mod-02)
      const queueRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/opd/queue', method: 'GET', headers: { Authorization: `Bearer ${doctorToken}` } }
      );
      if (queueRes.status !== 403) throw new Error(`Expected 403 for doctor viewing OPD queue, got ${queueRes.status}`);

      // 6g. Permitted to Search Patients (Mod-03 prerequisite)
      const searchRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: `/api/patients/search?q=${testPatient.sehatPatientId}`, method: 'GET', headers: { Authorization: `Bearer ${doctorToken}` } }
      );
      if (searchRes.status !== 200) throw new Error(`Expected 200 for doctor searching patient, got ${searchRes.status}`);

      // 6h. Permitted to View Patient EHR Baseline Summary (Mod-03)
      const ehrRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}`, method: 'GET', headers: { Authorization: `Bearer ${doctorToken}` } }
      );
      if (ehrRes.status !== 200) throw new Error(`Expected 200 for doctor viewing EHR, got ${ehrRes.status}`);

      // 6i. Permitted to View Longitudinal Timeline (Mod-03)
      const timeRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}/timeline`, method: 'GET', headers: { Authorization: `Bearer ${doctorToken}` } }
      );
      if (timeRes.status !== 200) throw new Error(`Expected 200 for doctor viewing timeline, got ${timeRes.status}`);

      // 6j. Permitted to View Patient Historical Documents & Scans (Mod-03)
      const docsRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: `/api/documents/patient/${testPatient._id}`, method: 'GET', headers: { Authorization: `Bearer ${doctorToken}` } }
      );
      if (docsRes.status !== 200) throw new Error(`Expected 200 for doctor viewing documents, got ${docsRes.status}`);

      // 6k. Permitted to Add Clinical Entry (Mod-03)
      const addEntryRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}/entries`, method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorToken}` },
        },
        {
          entryType: 'Diagnosis',
          title: 'Acute Bronchitis',
          description: 'Patient presented with dry cough and mild fever.',
          recordDate: '2026-11-30',
          vitals: { bloodPressure: '120/80', temperatureC: 37.2, pulseRate: 78, weightKg: 65 }
        }
      );
      if (addEntryRes.status !== 201) throw new Error(`Expected 201 for doctor adding clinical entry, got ${addEntryRes.status}`);

      // 6l. Permitted to Update Baseline Vitals & Summary (Mod-03)
      const summaryRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}/summary`, method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${doctorToken}` },
        },
        {
          allergies: ['Penicillin'],
          chronicConditions: ['Asthma'],
          baselineVitals: { bloodPressure: '120/80', temperatureC: 37.0, pulseRate: 74, weightKg: 65 }
        }
      );
      if (summaryRes.status !== 200) throw new Error(`Expected 200 for doctor updating summary, got ${summaryRes.status}`);
    });

    // 7. Lab Technician & Pharmacist RBAC: Shield Mod-02 and Mod-03 from unauthorized access
    await test('Lab Technician & Pharmacist: Mod-02 & Mod-03 Shielded (HTTP 403) from Token Issue, EHR & Summary Edit', async () => {
      for (const { token, name } of [{ token: labTechToken, name: 'Lab Tech' }, { token: pharmacistToken, name: 'Pharmacist' }]) {
        // 7a. Blocked from Token Generation
        const tokRes = await runRequest(
          {
            hostname: '127.0.0.1', port: PORT, path: '/api/opd/tokens', method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          },
          { patientId: testPatient.sehatPatientId, department: 'General Medicine' }
        );
        if (tokRes.status !== 403) throw new Error(`Expected 403 for ${name} generating token, got ${tokRes.status}`);

        // 7b. Blocked from Updating Health Summary
        const sumRes = await runRequest(
          {
            hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}/summary`, method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          },
          { allergies: ['Unauthorized Edit'] }
        );
        if (sumRes.status !== 403) throw new Error(`Expected 403 for ${name} editing summary, got ${sumRes.status}`);

        // 7c. Blocked from Viewing EHR Timeline (Restricted clinical data shielded)
        const timeRes = await runRequest(
          { hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}/timeline`, method: 'GET', headers: { Authorization: `Bearer ${token}` } }
        );
        if (timeRes.status !== 403) throw new Error(`Expected 403 for ${name} viewing timeline, got ${timeRes.status}`);
      }

      // 7d. Verify Doctor IS authorized for Timeline
      const docTimeRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: `/api/ehr/${testPatient.sehatPatientId}/timeline`, method: 'GET', headers: { Authorization: `Bearer ${doctorToken}` } }
      );
      if (docTimeRes.status !== 200) throw new Error(`Expected 200 for Doctor viewing timeline, got ${docTimeRes.status}`);
    });

    // 8. Requirement 7: Prevent users from changing their own role or permissions
    await test('Req 7: Prevent Self-Privilege Escalation (HTTP 403 on self-role/permission modification)', async () => {
      // Limited admin attempts to elevate their own role to super-admin
      const res = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/auth/users/${limitedAdminUser.id}`, method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${limitedAdminToken}` },
        },
        { roleName: 'administrator', customPermissions: ['*'] }
      );

      if (res.status !== 403) {
        throw new Error(`Expected HTTP 403 for self-privilege escalation, got ${res.status}`);
      }
      if (!res.body.message || !res.body.message.includes('Security violation')) {
        throw new Error(`Expected security violation message, got ${JSON.stringify(res.body)}`);
      }

      // Check AuditLog for PRIVILEGE_ESCALATION_BLOCKED
      const alertLog = await AuditLog.findOne({
        userId: limitedAdminUser.id,
        action: 'PRIVILEGE_ESCALATION_BLOCKED',
      });
      if (!alertLog) throw new Error('Expected PRIVILEGE_ESCALATION_BLOCKED entry in AuditLog');
    });

    // 9. Requirement 7b: Prevent admin from deactivating or locking their own active account
    await test('Req 7b: Prevent Administrator Self-Deactivation (HTTP 403 on self-status lock)', async () => {
      const res = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/auth/users/${superAdminUser.id}/status`, method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        },
        { accountStatus: 'inactive' }
      );

      if (res.status !== 403) {
        throw new Error(`Expected HTTP 403 on self-deactivation attempt, got ${res.status}`);
      }
    });

    // 10. Requirement 6: Inactive / Locked Account Rejection
    await test('Req 6: Inactive or Locked Accounts are BLOCKED from Login and API Access (HTTP 403)', async () => {
      // 10a. Admin deactivates receptionist account
      const deactRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/auth/users/${receptionistUser.id}/status`, method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        },
        { accountStatus: 'inactive' }
      );
      if (deactRes.status !== 200) throw new Error('Failed to deactivate receptionist account');

      // 10b. Deactivated user attempts API request with previous token -> 403
      const apiRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/patients/search', method: 'GET', headers: { Authorization: `Bearer ${receptionistToken}` } }
      );
      if (apiRes.status !== 403) throw new Error(`Expected 403 for inactive user API access, got ${apiRes.status}`);

      // 10c. Deactivated user attempts login -> 403
      const loginRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/login', method: 'POST', headers: { 'Content-Type': 'application/json' } },
        { username: receptionistUser.username, password: 'Password@12345' }
      );
      if (loginRes.status !== 403) throw new Error(`Expected 403 for inactive user login, got ${loginRes.status}`);

      // Reactivate receptionist for remaining tests
      await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/auth/users/${receptionistUser.id}/status`, method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        },
        { accountStatus: 'active' }
      );
    });

    // 11. Requirement 6b: Unauthenticated, Malformed & Expired Token Rejection
    await test('Req 6b: Unauthenticated, Malformed & Expired Tokens Rejected with HTTP 401', async () => {
      // 11a. Missing token -> 401
      const noTokenRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/me', method: 'GET' }
      );
      if (noTokenRes.status !== 401) throw new Error(`Expected 401 on missing token, got ${noTokenRes.status}`);

      // 11b. Malformed token -> 401
      const badTokenRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/me', method: 'GET', headers: { Authorization: 'Bearer thisisobviouslynotajwt' } }
      );
      if (badTokenRes.status !== 401) throw new Error(`Expected 401 on malformed token, got ${badTokenRes.status}`);

      // 11c. Expired token -> 401
      const expiredToken = jwt.sign(
        { id: superAdminUser.id, username: superAdminUser.username, role: 'administrator' },
        process.env.JWT_SECRET || 'seehat_pakistan_secure_jwt_secret_key_2026_fyp',
        { expiresIn: '-10s' }
      );
      const expiredRes = await runRequest(
        { hostname: '127.0.0.1', port: PORT, path: '/api/auth/me', method: 'GET', headers: { Authorization: `Bearer ${expiredToken}` } }
      );
      if (expiredRes.status !== 401) throw new Error(`Expected 401 on expired token, got ${expiredRes.status}`);
      if (!expiredRes.body.message || !expiredRes.body.message.includes('expired')) {
        throw new Error(`Expected expiration message, got ${JSON.stringify(expiredRes.body)}`);
      }
    });

    // 12. Requirement 10: Audit Log Verification for Permission Changes & Unauthorized Access
    await test('Req 10: Security Audits Logged for Permission Updates & Access Violations', async () => {
      // Update doctor permissions via Super Admin
      const updateRes = await runRequest(
        {
          hostname: '127.0.0.1', port: PORT, path: `/api/auth/users/${doctorUser.id}`, method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${superAdminToken}` },
        },
        { customPermissions: ['search_patient', 'view_patient_ehr', 'view_timeline'] }
      );
      if (updateRes.status !== 200) throw new Error('Failed to update doctor permissions');

      // Verify AuditLog for PERMISSIONS_UPDATED
      const permAudit = await AuditLog.findOne({
        action: 'PERMISSIONS_UPDATED',
        userId: superAdminUser.id,
      }).sort({ createdAt: -1 });

      if (!permAudit) throw new Error('Expected PERMISSIONS_UPDATED audit log entry');

      // Verify AuditLog for UNAUTHORIZED_ACCESS_ATTEMPT from earlier tests
      const unauthAudit = await AuditLog.findOne({
        action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
      }).sort({ createdAt: -1 });

      if (!unauthAudit) throw new Error('Expected UNAUTHORIZED_ACCESS_ATTEMPT audit log entry');
    });

  } catch (fatalErr) {
    console.error('Fatal Test Error:', fatalErr);
    failedCount++;
  } finally {
    await restoreAdmin2FA();
    server.close();
    await mongoose.disconnect();

    console.log('\n====================================================');
    console.log(`Test Execution Finished: ${passedCount} Passed, ${failedCount} Failed`);
    console.log('====================================================');

    process.exit(failedCount > 0 ? 1 : 0);
  }
};

runTestSuite();
