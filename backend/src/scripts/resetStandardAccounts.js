require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const User = require('../models/User');
const Role = require('../models/Role');

const syncAccounts = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/seehat_pakistan';
    await mongoose.connect(mongoUri);
    console.log('[Sync] Connected to MongoDB');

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
        plainPassword: 'Admin@12345',
      },
      {
        username: 'israr',
        fullName: 'Dr. Israr Khan',
        email: 'israr.khan@seehat.gov.pk',
        role: doctorRole._id,
        department: 'General Medicine',
        plainPassword: 'Password@12345',
      },
      {
        username: 'receptionist',
        fullName: 'Fatima Noor',
        email: 'fatima.noor@seehat.gov.pk',
        role: receptionistRole._id,
        department: 'Front-Desk OPD',
        plainPassword: 'Password@12345',
      },
      {
        username: 'lab_technician',
        fullName: 'Bilal Ahmed',
        email: 'bilal.ahmed@seehat.gov.pk',
        role: labRole._id,
        department: 'Pathology & Diagnostics',
        plainPassword: 'Password@12345',
      },
      {
        username: 'pharmacist',
        fullName: 'Ayesha Malik',
        email: 'ayesha.malik@seehat.gov.pk',
        role: pharmacyRole._id,
        department: 'Hospital Pharmacy',
        plainPassword: 'Password@12345',
      },
    ];

    for (const acc of standardAccounts) {
      const passwordHash = await User.hashPassword(acc.plainPassword);
      let user = await User.findOne({ username: acc.username });
      if (!user) {
        user = await User.create({
          username: acc.username,
          fullName: acc.fullName,
          email: acc.email,
          role: acc.role,
          department: acc.department,
          customPermissions: acc.customPermissions || [],
          passwordHash,
          accountStatus: 'active',
        });
        console.log(`[Created] @${acc.username}`);
      } else {
        user.fullName = acc.fullName;
        user.email = acc.email;
        user.role = acc.role;
        user.department = acc.department;
        if (acc.customPermissions) user.customPermissions = acc.customPermissions;
        user.passwordHash = passwordHash;
        user.accountStatus = 'active';
        await user.save();
        console.log(`[Updated & Password Synced] @${acc.username}`);
      }
    }

    console.log('[Sync] All standard accounts synchronized with valid passwords.');
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('[Sync Error]', err);
    process.exit(1);
  }
};

syncAccounts();
