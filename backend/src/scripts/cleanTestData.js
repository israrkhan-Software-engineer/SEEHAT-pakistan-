require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const User = require('../models/User');
const Role = require('../models/Role');

const cleanup = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/seehat_pakistan';
    await mongoose.connect(mongoUri);
    console.log('[Cleanup] Connected to MongoDB.');

    // Find all users
    const allUsers = await User.find({}).populate('role');
    console.log(`[Cleanup] Total users found before cleanup: ${allUsers.length}`);

    // Patterns of test accounts to remove
    const testPattern = /^(rec_ehr_|doc_ehr_|rec_rbac_|doc_rbac_|lab_rbac_|pharm_rbac_|admin_lim_|rec_\d+|doc_\d+|unauth_)/i;

    const toDeleteIds = [];
    for (const u of allUsers) {
      if (testPattern.test(u.username)) {
        toDeleteIds.push(u._id);
        console.log(`[Remove] Staged test user: @${u.username} (${u.fullName})`);
      }
    }

    if (toDeleteIds.length > 0) {
      const deleteResult = await User.deleteMany({ _id: { $in: toDeleteIds } });
      console.log(`[Cleanup] Successfully deleted ${deleteResult.deletedCount} temporary test user accounts.`);
    } else {
      console.log('[Cleanup] No temporary test accounts found matching pattern.');
    }

    // Ensure clean standard accounts exist for each role
    const adminRole = await Role.findOne({ roleName: 'administrator' });
    const doctorRole = await Role.findOne({ roleName: 'doctor' });
    const receptionistRole = await Role.findOne({ roleName: 'receptionist' });
    const labRole = await Role.findOne({ roleName: 'lab_technician' });
    const pharmacyRole = await Role.findOne({ roleName: 'pharmacist' });

    const standardAccounts = [
      {
        username: 'admin',
        fullName: 'System Administrator',
        email: 'admin@seehat.gov.pk',
        role: adminRole._id,
        customPermissions: ['*'],
        department: 'Administration',
      },
      {
        username: 'israr',
        fullName: 'Dr. Israr Khan',
        email: 'israr.khan@seehat.gov.pk',
        role: doctorRole._id,
        department: 'General Medicine',
      },
      {
        username: 'receptionist',
        fullName: 'Fatima Noor',
        email: 'fatima.noor@seehat.gov.pk',
        role: receptionistRole._id,
        department: 'Front-Desk OPD',
      },
      {
        username: 'lab_technician',
        fullName: 'Bilal Ahmed',
        email: 'bilal.ahmed@seehat.gov.pk',
        role: labRole._id,
        department: 'Pathology & Diagnostics',
      },
      {
        username: 'pharmacist',
        fullName: 'Ayesha Malik',
        email: 'ayesha.malik@seehat.gov.pk',
        role: pharmacyRole._id,
        department: 'Hospital Pharmacy',
      },
    ];

    const defaultPasswordHash = await User.hashPassword('Password@12345');

    for (const acc of standardAccounts) {
      const existing = await User.findOne({ username: acc.username });
      if (!existing) {
        await User.create({
          ...acc,
          passwordHash: defaultPasswordHash,
          accountStatus: 'active',
        });
        console.log(`[Standard Account Created] @${acc.username} (${acc.fullName})`);
      } else {
        existing.fullName = acc.fullName;
        existing.department = acc.department;
        existing.role = acc.role;
        if (acc.customPermissions) existing.customPermissions = acc.customPermissions;
        existing.accountStatus = 'active';
        await existing.save();
        console.log(`[Standard Account Verified] @${acc.username} (${acc.fullName})`);
      }
    }

    // Also remove duplicate 'isarar' typo if 'israr' exists
    const typoUser = await User.findOne({ username: 'isarar' });
    if (typoUser) {
      await User.deleteOne({ _id: typoUser._id });
      console.log("[Cleanup] Removed duplicate typo account @isarar.");
    }

    const remainingUsers = await User.find({}).populate('role', 'roleName displayName');
    console.log(`\n[Cleanup Finished] Clean active staff accounts remaining: ${remainingUsers.length}`);
    remainingUsers.forEach((u) => {
      console.log(` - @${u.username} | ${u.fullName} | Role: ${u.role?.displayName} | Status: ${u.accountStatus}`);
    });

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('[Cleanup Error]', error);
    process.exit(1);
  }
};

cleanup();
