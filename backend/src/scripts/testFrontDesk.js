require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const http = require('http');
const app = require('../app');
const { loginWithOptional2FA } = require('./testAuthHelper');

const PORT = 5056;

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
  console.log('SEEHAT Pakistan - Mod-02 Verification Suite');
  console.log('Testing SRS FR-03, FR-04, FR-05 & SDS ALG-02/03/04');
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
  const uniqueDigits = String(Date.now()).slice(-7);
  const testCnic = `35202-${uniqueDigits}-1`;
  let registeredPatient = null;
  let generatedToken = null;

  // Login as admin
  await test('Authenticate Admin for Mod-02 Tests', async () => {
    const { res, restore } = await loginWithOptional2FA(runRequest, PORT, {
      identifier: 'admin',
      password: 'Admin@12345',
      expectedRole: 'administrator',
    });
    restoreAdmin2FA = restore;
    if (res.status !== 200 || !res.body.token) throw new Error(`Admin login failed: ${JSON.stringify(res.body)}`);
    adminToken = res.body.token;
  });

  // TC-04 & TC-06: Register new patient + verify SEHAT ID
  await test('TC-04 & TC-06: Register New Patient & Generate Unique SEHAT ID', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/patients/register', method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      {
        identificationType: 'CNIC',
        cnic: testCnic,
        fullName: 'Ahmed Raza',
        guardianName: 'Muhammad Raza',
        gender: 'Male',
        age: 34,
        contactNumber: '0300-1234567',
        bloodGroup: 'B+',
        address: 'G-10/4, Islamabad',
      }
    );

    if (res.status !== 201 || !res.body.patient?.sehatPatientId) {
      throw new Error(`Expected 201 and sehatPatientId, got ${res.status} (${JSON.stringify(res.body)})`);
    }
    if (!/^SP-\d{6}-\d{5}$/.test(res.body.patient.sehatPatientId)) {
      throw new Error(`Invalid SEHAT ID format: ${res.body.patient.sehatPatientId}`);
    }
    registeredPatient = res.body.patient;
  });

  // TC-05: Duplicate CNIC check
  await test('TC-05: Detect & Reject Duplicate CNIC Registration (HTTP 409)', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/patients/register', method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      {
        identificationType: 'CNIC',
        cnic: testCnic,
        fullName: 'Duplicate Ahmed',
        gender: 'Male',
        contactNumber: '0300-9999999',
      }
    );

    if (res.status !== 409) {
      throw new Error(`Expected HTTP 409 Conflict, got ${res.status}`);
    }
  });

  // Guardian CNIC support for minor
  await test('Pediatric Minor Registration via Guardian CNIC', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/patients/register', method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      {
        identificationType: 'Guardian CNIC',
        cnic: testCnic,
        fullName: 'Zainab Ahmed (Minor)',
        guardianName: 'Ahmed Raza',
        gender: 'Female',
        age: 6,
        contactNumber: '0300-1234567',
      }
    );
    if (res.status !== 201) throw new Error(`Expected 201 for Guardian CNIC minor, got ${res.status}`);
  });

  // TC-07: Search patient by CNIC and SEHAT ID
  await test('TC-07: Search Patient by CNIC & SEHAT Patient ID', async () => {
    const byCnic = await runRequest({
      hostname: 'localhost', port: PORT,
      path: `/api/patients/search?cnic=${encodeURIComponent(testCnic)}`,
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (byCnic.status !== 200 || byCnic.body.count < 1) throw new Error('Search by CNIC failed');

    const byId = await runRequest({
      hostname: 'localhost', port: PORT,
      path: `/api/patients/${registeredPatient.sehatPatientId}`,
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (byId.status !== 200 || byId.body.patient.fullName !== 'Ahmed Raza') {
      throw new Error('Get patient by SEHAT ID failed');
    }
  });

  // TC-08: OPD Token Generation & Duplicate Prevention
  await test('TC-08: Generate OPD Token & Prevent Duplicate Active Token', async () => {
    const res = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/opd/tokens', method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      {
        patientId: registeredPatient.sehatPatientId,
        department: 'General Medicine',
        presentingSymptoms: 'Fever and headache',
        priority: 'Normal',
      }
    );
    if (res.status !== 201 || !res.body.token?.tokenDisplay) {
      throw new Error(`Expected 201 and tokenDisplay, got ${res.status}`);
    }
    generatedToken = res.body.token;

    // Attempt duplicate active token in same department
    const dupRes = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: '/api/opd/tokens', method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      {
        patientId: registeredPatient.sehatPatientId,
        department: 'General Medicine',
      }
    );
    if (dupRes.status !== 409) throw new Error(`Expected 409 for duplicate token, got ${dupRes.status}`);
  });

  // Queue retrieval and status transitions
  await test('FR-05: Retrieve Live OPD Queue & Transition Token Status', async () => {
    const qRes = await runRequest({
      hostname: 'localhost', port: PORT, path: '/api/opd/queue', method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (qRes.status !== 200 || qRes.body.count < 1) throw new Error('Queue retrieval failed');

    const callRes = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: `/api/opd/tokens/${generatedToken._id}/status`, method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      { queueStatus: 'In-Consultation' }
    );
    if (callRes.status !== 200 || callRes.body.token.queueStatus !== 'In-Consultation') {
      throw new Error('Status transition to In-Consultation failed');
    }

    const doneRes = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: `/api/opd/tokens/${generatedToken._id}/status`, method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      { queueStatus: 'Completed' }
    );
    if (doneRes.status !== 200 || doneRes.body.token.queueStatus !== 'Completed') {
      throw new Error('Status transition to Completed failed');
    }
  });

  // FR-04: Historical Document Upload (multipart/form-data) & Review
  await test('FR-04: Upload Historical Document & Save Staff Review', async () => {
    const boundary = '----SeehatTestBoundary12345';
    // Minimal 1x1 PNG buffer
    const pngBytes = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );

    const payloadStart = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="patientId"\r\n\r\n${registeredPatient.sehatPatientId}\r\n` +
      `--${boundary}\r\nContent-Disposition: form-data; name="documentType"\r\n\r\nLab Report\r\n` +
      `--${boundary}\r\nContent-Disposition: form-data; name="document"; filename="test-report.png"\r\nContent-Type: image/png\r\n\r\n`
    );
    const payloadEnd = Buffer.from(`\r\n--${boundary}--\r\n`);
    const bodyBuffer = Buffer.concat([payloadStart, pngBytes, payloadEnd]);

    const uploadRes = await new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: 'localhost',
          port: PORT,
          path: '/api/documents/upload',
          method: 'POST',
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'Content-Type': `multipart/form-data; boundary=${boundary}`,
            'Content-Length': bodyBuffer.length,
          },
        },
        (res) => {
          let data = '';
          res.on('data', (c) => { data += c; });
          res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
        }
      );
      req.on('error', reject);
      req.write(bodyBuffer);
      req.end();
    });

    if (uploadRes.status !== 201 || !uploadRes.body.document?._id) {
      throw new Error(`Upload failed: ${uploadRes.status} (${JSON.stringify(uploadRes.body)})`);
    }

    const reviewRes = await runRequest(
      {
        hostname: 'localhost', port: PORT, path: `/api/documents/${uploadRes.body.document._id}/review`, method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      },
      {
        extractedText: 'Hemoglobin: 13.5 g/dL\nWBC: 7200 /uL',
        reportDate: '27/11/2026',
        notes: 'Verified manually by front-desk clerk',
        markCompleted: true,
      }
    );

    if (reviewRes.status !== 200 || reviewRes.body.document.ocrStatus !== 'Completed') {
      throw new Error('Document review failed');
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
