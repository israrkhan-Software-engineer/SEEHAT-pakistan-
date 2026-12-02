const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, 'Username must be at least 3 characters'],
    },
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
    },
    role: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
      required: [true, 'User role is required'],
    },
    customPermissions: {
      type: [String],
      default: undefined,
    },
    department: {
      type: String,
      trim: true,
      default: 'General',
    },
    accountStatus: {
      type: String,
      enum: ['active', 'inactive', 'locked'],
      default: 'active',
    },
    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    twoFactorSecret: {
      type: String,
      default: null,
      select: false,
    },
    twoFactorPendingSecret: {
      type: String,
      default: null,
      select: false,
    },
    lastLogin: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Method to verify candidate password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.passwordHash);
};

// Method to get effective permissions (custom permissions override/extend role permissions)
userSchema.methods.getEffectivePermissions = function () {
  if (Array.isArray(this.customPermissions)) {
    return this.customPermissions;
  }
  if (this.role && Array.isArray(this.role.permissions)) {
    return this.role.permissions;
  }
  return [];
};

// Check if user has a specific permission
userSchema.methods.hasPermission = function (permission) {
  const perms = this.getEffectivePermissions();
  return perms.includes('*') || perms.includes(permission);
};

// Check if user has any of the specified permissions
userSchema.methods.hasAnyPermission = function (permissions) {
  if (!Array.isArray(permissions) || permissions.length === 0) return true;
  const perms = this.getEffectivePermissions();
  if (perms.includes('*')) return true;
  return permissions.some((p) => perms.includes(p));
};

// Check if user has all of the specified permissions
userSchema.methods.hasAllPermissions = function (permissions) {
  if (!Array.isArray(permissions) || permissions.length === 0) return true;
  const perms = this.getEffectivePermissions();
  if (perms.includes('*')) return true;
  return permissions.every((p) => perms.includes(p));
};

// Static helper to hash password
userSchema.statics.hashPassword = async function (plainPassword) {
  const salt = await bcrypt.genSalt(10);
  return await bcrypt.hash(plainPassword, salt);
};

module.exports = mongoose.model('User', userSchema);
