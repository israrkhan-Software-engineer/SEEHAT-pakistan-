require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const http = require('http');
const app = require('../app');
const { loginWithOptional2FA } = require('./testAuthHelper');

const PORT = 5057;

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
  console.log('SEEHAT Pakistan - Mod-03 EHR Verification Suite');
  console.log('Testing SRS FR-06, FR-07 & SDS ALG-05 (Timeline)');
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
    let adminToken = null;
    let doctorToken = null;
    let receptionistToken = null;
    let testPatient = null;

    // 1. Authenticate Admin and create test Doctor & Receptionist
    await test('Prerequisite: Admin, Doctor & Receptionist Authentication for EHR Testing', async () => {
      // Login as admin
      const { res: adminRes, restore } = await loginWithOptional2FA(runRequest, PORT, {
        identifier: 'admin',
        password: 'Admin@12345',
        expectedRole: 'administrator',
      });
      restoreAdmin2FA = restore;

      if (adminRes.status !== 200 || !adminRes.body.token) {
        throw new Error(`Admin login failed: ${JSON.stringify(adminRes.body)}`);
      }
      adminToken = adminRes.body.token;

      // Register temporary test Doctor
      const docSuffix = Date.now().toString().slice(-6);
      const docUsername = `doc_ehr_${docSuffix}`;
      const docRegRes = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: '/api/auth/register-staff',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
      }, {
        username: docUsername,
        fullName: 'Dr. Tariq EHR Test',
        email: `${docUsername}@seehat.gov.pk`,
        password: 'Password@12345',
        roleName: 'doctor',
        department: 'General Medicine',
      });

      if (docRegRes.status !== 201) {
        throw new Error(`Doctor registration failed: ${JSON.stringify(docRegRes.body)}`);
      }

      // Login as Doctor
      const docLoginRes = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }, {
        username: docUsername,
        password: 'Password@12345',
      });

      if (docLoginRes.status !== 200 || !docLoginRes.body.token) {
        throw new Error('Doctor login failed');
      }
      doctorToken = docLoginRes.body.token;

      // Register temporary test Receptionist
      const recUsername = `rec_ehr_${docSuffix}`;
      await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: '/api/auth/register-staff',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
      }, {
        username: recUsername,
        fullName: 'Receptionist Sana EHR',
        email: `${recUsername}@seehat.gov.pk`,
        password: 'Password@12345',
        roleName: 'receptionist',
        department: 'Front-Desk',
      });

      const recLoginRes = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: '/api/auth/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }, {
        username: recUsername,
        password: 'Password@12345',
      });

      if (recLoginRes.status === 200) {
        receptionistToken = recLoginRes.body.token;
      }
    });

    // 2. Setup or resolve a test patient via /api/patients/register
    await test('Prerequisite: Setup / Register Test Patient for EHR Testing', async () => {
      const uniqueDigits = String(Date.now()).slice(-7);
      const testCnic = `35202-${uniqueDigits}-1`;

      const regRes = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: '/api/patients/register',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
      }, {
        identificationType: 'CNIC',
        cnic: testCnic,
        fullName: 'Zainab Bibi',
        guardianName: 'Muhammad Bibi',
        gender: 'Female',
        age: 32,
        contactNumber: '0300-9988776',
        bloodGroup: 'B+',
        address: 'Satellite Town, Rawalpindi',
      });

      if (regRes.status !== 201 || !regRes.body.patient?.sehatPatientId) {
        throw new Error(`Patient registration failed: ${JSON.stringify(regRes.body)}`);
      }
      testPatient = regRes.body.patient;
    });

    // 3. TC-09: Retrieve EHR Profile and baseline summary (GET /api/ehr/:patientId)
    await test('TC-09: Retrieve Patient EHR baseline summary via SehatPatientId (SRS FR-06)', async () => {
      const res = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/ehr/${testPatient.sehatPatientId}`,
        method: 'GET',
        headers: {
          Authorization: `Bearer ${doctorToken}`,
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
      }
      if (!res.body.success || !res.body.patient || !res.body.healthRecord) {
        throw new Error('EHR response did not return expected patient and healthRecord objects');
      }
      if (res.body.patient.sehatPatientId !== testPatient.sehatPatientId) {
        throw new Error(`Patient ID mismatch: expected ${testPatient.sehatPatientId}, got ${res.body.patient.sehatPatientId}`);
      }
    });

    // 4. Update Baseline Health Summary (PUT /api/ehr/:patientId/summary)
    await test('Mod-03: Update Patient Baseline Summary (Allergies, Conditions, Vitals)', async () => {
      const summaryPayload = {
        allergies: ['Penicillin', 'Dust mites'],
        chronicConditions: ['Hypertension', 'Type-2 Diabetes'],
        currentMedications: ['Metformin 500mg BID', 'Amlodipine 5mg OD'],
        baselineVitals: {
          bloodPressure: '130/85',
          pulseRate: 76,
          respiratoryRate: 18,
          temperature: 98.4,
          oxygenSaturation: 98,
          bmi: 24.2,
        },
        clinicalSummaryNotes: 'Patient managed on oral hypoglycemics and antihypertensives. Compliant with diet.',
      };

      const res = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/ehr/${testPatient.sehatPatientId}/summary`,
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${doctorToken}`,
        },
      }, summaryPayload);

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
      }
      const record = res.body.healthRecord;
      if (!record.allergies.includes('Penicillin') || !record.chronicConditions.includes('Hypertension')) {
        throw new Error('Allergies or chronic conditions were not saved accurately');
      }
      if (record.baselineVitals.bloodPressure !== '130/85') {
        throw new Error(`Vitals mismatch: expected '130/85', got ${record.baselineVitals.bloodPressure}`);
      }
    });

    // 5. Add dated clinical entries across different dates (POST /api/ehr/:patientId/entries)
    await test('Mod-03: Add dated clinical entries to EHR across multiple dates (SRS FR-06)', async () => {
      const entriesToAdd = [
        {
          entryType: 'Visit',
          title: 'Initial General Medicine Consultation',
          details: 'Patient presented with headache and mild fatigue.',
          eventDate: new Date('2026-01-15T10:00:00Z'),
          department: 'General Medicine',
          vitals: { bloodPressure: '135/88', pulseRate: 80, temperature: 98.6 },
        },
        {
          entryType: 'Lab Result',
          title: 'Fasting Blood Glucose & HbA1c Lab Report',
          details: 'HbA1c: 7.1%, Fasting Blood Sugar: 142 mg/dL. Renal function test normal.',
          eventDate: new Date('2026-03-10T09:30:00Z'),
          department: 'Pathology',
        },
        {
          entryType: 'Diagnosis',
          title: 'Confirmed Essential Hypertension & T2DM',
          details: 'Confirmed Stage 1 Hypertension and moderate T2DM control.',
          icd10Code: 'I10',
          eventDate: new Date('2026-03-15T11:00:00Z'),
          department: 'General Medicine',
        },
        {
          entryType: 'Prescription',
          title: 'Updated Antihypertensive & Metformin Regimen',
          details: 'Metformin 500mg BID, Amlodipine 5mg OD prescribed for 90 days.',
          eventDate: new Date('2026-03-15T11:30:00Z'),
          department: 'General Medicine',
        },
        {
          entryType: 'Clinical Note',
          title: 'Follow-up Routine Checkup',
          details: 'Blood pressure controlled at 128/82. Patient reports improved energy.',
          eventDate: new Date('2026-08-20T14:00:00Z'),
          department: 'General Medicine',
          vitals: { bloodPressure: '128/82', pulseRate: 74, temperature: 98.2 },
        },
      ];

      for (const entry of entriesToAdd) {
        const res = await runRequest({
          hostname: '127.0.0.1',
          port: PORT,
          path: `/api/ehr/${testPatient.sehatPatientId}/entries`,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${doctorToken}`,
          },
        }, entry);

        if (res.status !== 201) {
          throw new Error(`Failed to add entry ${entry.title}: got ${res.status} - ${JSON.stringify(res.body)}`);
        }
      }
    });

    // 6. TC-10: Retrieve Longitudinal Chronological Timeline and verify strict date sorting (GET /api/ehr/:patientId/timeline)
    await test('TC-10: Retrieve Chronological Timeline with strict date sorting (SRS FR-07, SDS ALG-05)', async () => {
      const res = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/ehr/${testPatient.sehatPatientId}/timeline?order=desc`,
        method: 'GET',
        headers: {
          Authorization: `Bearer ${doctorToken}`,
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}: ${JSON.stringify(res.body)}`);
      }
      const timeline = res.body.timeline;
      if (!Array.isArray(timeline) || timeline.length < 5) {
        throw new Error(`Expected at least 5 timeline items, received ${timeline?.length}`);
      }

      // Verify strict descending date order
      for (let i = 0; i < timeline.length - 1; i++) {
        const current = new Date(timeline[i].eventDate).getTime();
        const next = new Date(timeline[i + 1].eventDate).getTime();
        if (current < next) {
          throw new Error(`Timeline sorting violation at index ${i}: ${timeline[i].eventDate} is older than ${timeline[i + 1].eventDate}`);
        }
      }

      // Most recent entry must be August 2026 Follow-up Routine Checkup
      if (!timeline[0].title.includes('Follow-up Routine Checkup')) {
        throw new Error(`Expected latest entry to be Follow-up Routine Checkup, found: ${timeline[0].title}`);
      }
    });

    // 7. Mod-03: Filter timeline by entry type (GET /api/ehr/:patientId/timeline?type=Lab Result)
    await test('Mod-03: Filter timeline by event type (type=Lab Result)', async () => {
      const res = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/ehr/${testPatient.sehatPatientId}/timeline?type=Lab%20Result`,
        method: 'GET',
        headers: {
          Authorization: `Bearer ${doctorToken}`,
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200, got ${res.status}`);
      }
      const timeline = res.body.timeline;
      if (timeline.length !== 1) {
        throw new Error(`Expected exactly 1 Lab Result timeline entry, got ${timeline.length}`);
      }
      if (timeline[0].type !== 'Lab Result') {
        throw new Error(`Expected type 'Lab Result', got ${timeline[0].type}`);
      }
    });

    // 8. TC-11: Empty State Handling for patient with no history
    await test('TC-11: Empty State Handling for newly registered patient with no EHR entries', async () => {
      const uniqueDigits2 = String(Date.now()).slice(-7);
      const regRes = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: '/api/patients/register',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
      }, {
        identificationType: 'CNIC',
        cnic: `35201-${uniqueDigits2}-3`,
        fullName: 'Hamza Tariq (New Patient)',
        gender: 'Male',
        age: 22,
        contactNumber: '0311-2233445',
        bloodGroup: 'O+',
        address: 'F-8/2, Islamabad',
      });

      if (regRes.status !== 201) {
        throw new Error(`Empty test patient registration failed: ${JSON.stringify(regRes.body)}`);
      }
      const emptyPatient = regRes.body.patient;

      const res = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/ehr/${emptyPatient.sehatPatientId}/timeline`,
        method: 'GET',
        headers: {
          Authorization: `Bearer ${doctorToken}`,
        },
      });

      if (res.status !== 200) {
        throw new Error(`Expected 200 for empty timeline, got ${res.status}`);
      }
      if (!Array.isArray(res.body.timeline) || res.body.timeline.length !== 0) {
        throw new Error(`Expected empty timeline array [], got ${JSON.stringify(res.body.timeline)}`);
      }
      if (res.body.totalEvents !== 0) {
        throw new Error(`Expected totalEvents: 0, got ${res.body.totalEvents}`);
      }
    });

    // 9. TC-12: Role-based access control and security validation
    await test('TC-12: Reject Unauthenticated and Unauthorized requests to EHR endpoints', async () => {
      // 9a. No token -> 401
      const unauthRes = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/ehr/${testPatient.sehatPatientId}`,
        method: 'GET',
      });
      if (unauthRes.status !== 401) {
        throw new Error(`Expected 401 for unauthenticated request, got ${unauthRes.status}`);
      }

      // 9b. Receptionist attempting to update clinical health summary -> 403 (only Doctor / Admin permitted)
      if (receptionistToken) {
        const forbiddenRes = await runRequest({
          hostname: '127.0.0.1',
          port: PORT,
          path: `/api/ehr/${testPatient.sehatPatientId}/summary`,
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${receptionistToken}`,
          },
        }, {
          allergies: ['Unauthorized update attempt'],
        });

        if (forbiddenRes.status !== 403) {
          throw new Error(`Expected 403 Forbidden for receptionist modifying clinical summary, got ${forbiddenRes.status}`);
        }
      }
    });

    // 10. Mod-03: Validation error handling on entry creation
    await test('Mod-03: Validate entry creation rejects invalid types and empty titles', async () => {
      const invalidRes = await runRequest({
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/ehr/${testPatient.sehatPatientId}/entries`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${doctorToken}`,
        },
      }, {
        entryType: 'InvalidRandomType',
        title: '',
      });

      if (invalidRes.status !== 400) {
        throw new Error(`Expected 400 validation error, got ${invalidRes.status}`);
      }
      if (!invalidRes.body.errors || invalidRes.body.errors.length < 2) {
        throw new Error(`Expected at least 2 validation errors for invalid type & empty title, got ${JSON.stringify(invalidRes.body)}`);
      }
    });

  } catch (fatalError) {
    console.error('Fatal Test Suite Error:', fatalError);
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
