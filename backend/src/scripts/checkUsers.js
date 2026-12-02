require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Role = require('../models/Role');
const User = require('../models/User');

const check = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/seehat_pakistan');
  const users = await User.find({}).populate('role');
  console.log(`Total users found: ${users.length}`);
  for (const u of users) {
    const pw1 = await u.comparePassword('Password@12345');
    const pw2 = await u.comparePassword('Admin@12345');
    console.log(`Username: "${u.username}" | Role: ${u.role?.roleName} | Status: ${u.accountStatus} | Matches Password@12345: ${pw1} | Matches Admin@12345: ${pw2}`);
  }
  await mongoose.disconnect();
};

check().catch(console.error);
