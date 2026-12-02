require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Role = require('../models/Role');
const User = require('../models/User');

const defaultRoles = [
  {
    roleName: 'administrator',
    displayName: 'Hospital Administrator',
    description: 'System administration, user account management, role & permission assignments, and security audit log monitoring. Access restricted to explicitly assigned functions.',
    permissions: [
      'manage_users',
      'view_users',
      'create_user',
      'update_user',
      'manage_roles',
      'manage_permissions',
      'toggle_account_status',
      'reset_user_password',
      'view_audit_logs',
      'manage_system',
    ],
  },
  {
    roleName: 'receptionist',
    displayName: 'Front-Desk Receptionist',
    description: 'Patient identification, registration, demographic updates, OPD token generation, queue management, and historical document scanning. No access to clinical records or diagnoses.',
    permissions: [
      'search_patient',
      'register_patient',
      'view_patient_registration',
      'update_patient_registration',
      'access_identification_info',
      'upload_document',
      'review_document',
      'view_patient_documents',
      'generate_token',
      'view_opd_queue',
      'manage_opd_queue',
    ],
  },
  {
    roleName: 'doctor',
    displayName: 'Medical Officer / Doctor',
    description: 'Patient consultations, longitudinal clinical timeline review, diagnoses, allergies, vitals, clinical encounter documentation. Denied access to Mod-02 front-desk & registration.',
    permissions: [
      'search_patient',
      'view_patient_ehr',
      'view_medical_history',
      'view_diagnoses',
      'view_allergies',
      'view_treatments',
      'view_lab_results',
      'view_prescriptions',
      'view_timeline',
      'add_ehr_entry',
      'update_ehr_summary',
      'view_patient_documents',
      'review_document',
      'record_consultation',
      'request_lab_test',
      'create_prescription',
      'use_cdss',
    ],
  },
  {
    roleName: 'lab_technician',
    displayName: 'Laboratory Technician',
    description: 'Patient and sample verification. Future scope: view assigned lab orders, enter laboratory results, validate reports, and publish to EHR. No access to unrelated clinical records.',
    permissions: [
      'search_patient',
      'view_patient_profile',
      'view_patient_documents',
      'verify_samples',
      'view_lab_requests',
      'enter_lab_results',
      'validate_lab_reports',
      'finalize_lab_report',
      'publish_lab_report',
    ],
  },
  {
    roleName: 'pharmacist',
    displayName: 'Hospital Pharmacist',
    description: 'Medication management. Future scope: digital prescription verification, medication history review, dispensing status updates, and inventory tracking. No access to Mod-02 or Mod-03.',
    permissions: [
      'search_patient',
      'view_patient_profile',
      'view_prescriptions',
      'verify_prescriptions',
      'view_medicine_history',
      'dispense_medication',
      'update_dispensing_status',
      'manage_inventory',
      'view_stock_alerts',
    ],
  },
  {
    roleName: 'hospital_management',
    displayName: 'Hospital Management',
    description: 'Future scope: operational dashboards, aggregated registration statistics, OPD traffic statistics, lab and pharmacy metrics. No access to identifiable clinical records.',
    permissions: [
      'view_hospital_dashboards',
      'view_registration_stats',
      'view_opd_traffic_stats',
      'view_lab_pharmacy_stats',
      'view_operational_reports',
      'view_clinical_trends',
    ],
  },
  {
    roleName: 'patient',
    displayName: 'Registered Patient',
    description: 'Future scope: self-service patient portal with read-only access to own health records, laboratory reports, prescriptions, and visit history.',
    permissions: [
      'view_own_ehr',
      'view_own_reports',
      'view_own_prescriptions',
      'view_own_consultations',
    ],
  },
];

const seedDatabase = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/seehat_pakistan';
    await mongoose.connect(mongoUri);
    console.log(`[Seed] Connected to MongoDB at ${mongoUri}`);

    // Seed Roles
    for (const r of defaultRoles) {
      await Role.findOneAndUpdate(
        { roleName: r.roleName },
        { $set: r },
        { upsert: true, new: true }
      );
      console.log(`[Seed] Role verified/seeded: ${r.roleName}`);
    }

    // Seed Initial Administrator
    const adminRole = await Role.findOne({ roleName: 'administrator' });
    const existingAdmin = await User.findOne({ username: 'admin' });

    if (!existingAdmin) {
      const passwordHash = await User.hashPassword('Admin@12345');
      await User.create({
        username: 'admin',
        fullName: 'System Administrator',
        email: 'admin@seehat.gov.pk',
        passwordHash,
        role: adminRole._id,
        customPermissions: ['*'],
        department: 'Administration',
        accountStatus: 'active',
      });
      console.log(`[Seed] Default administrator account created: username 'admin', password 'Admin@12345'`);
    } else {
      existingAdmin.customPermissions = ['*'];
      existingAdmin.role = adminRole._id;
      existingAdmin.accountStatus = 'active';
      await existingAdmin.save();
      console.log(`[Seed] Administrator account 'admin' updated with super-admin permissions.`);
    }

    console.log('[Seed] Database initialization completed successfully.');
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('[Seed] Error seeding database:', error);
    process.exit(1);
  }
};

seedDatabase();
