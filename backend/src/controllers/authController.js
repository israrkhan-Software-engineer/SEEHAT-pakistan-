const jwt = require('jsonwebtoken');
const { generateSecret, generateURI, verifySync } = require('otplib');
const QRCode = require('qrcode');
const User = require('../models/User');
const Role = require('../models/Role');
const AuditLog = require('../models/AuditLog');

const getJwtSecret = () =>
  process.env.JWT_SECRET || 'seehat_pakistan_secure_jwt_secret_key_2026_fyp';

const getTwoFactorSetupSecret = () => `${getJwtSecret()}_2fa_setup`;

/**
 * Helper: Generate JWT Token
 */
const generateToken = (user, roleName) => {
  return jwt.sign(
    {
      id: user._id,
      username: user.username,
      role: roleName,
      purpose: 'access',
    },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '8h',
    }
  );
};

/**
 * Helper: Generate short-lived 2FA setup token (cannot access protected APIs)
 */
const generateSetupToken = (user) => {
  return jwt.sign(
    {
      id: user._id,
      username: user.username,
      purpose: '2fa_setup',
    },
    getTwoFactorSetupSecret(),
    { expiresIn: '10m' }
  );
};

/**
 * Helper: Format safe user response object
 */
const formatUserPayload = (user) => {
  const roleName = user.role ? user.role.roleName : 'unknown';
  return {
    id: user._id,
    username: user.username,
    fullName: user.fullName,
    email: user.email,
    role: roleName,
    roleDisplayName: user.role?.displayName,
    permissions: user.getEffectivePermissions(),
    department: user.department,
    accountStatus: user.accountStatus,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    lastLogin: user.lastLogin,
  };
};

/**
 * Helper: Verify 6-digit TOTP OTP against Base32 secret
 */
const verifyTotpCode = (secret, otp) => {
  if (!secret) return false;
  const cleanOtp = String(otp || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanOtp)) return false;

  try {
    const result = verifySync({
      secret,
      token: cleanOtp,
      epochTolerance: 30,
    });
    return Boolean(result && result.valid);
  } catch (err) {
    return false;
  }
};

/**
 * Helper: Prepare Google Authenticator QR enrollment data
 */
const prepareTwoFactorEnrollment = async (user) => {
  const secret = user.twoFactorPendingSecret || generateSecret();
  if (!user.twoFactorPendingSecret) {
    user.twoFactorPendingSecret = secret;
    await user.save();
  }

  const label = user.email || user.username;
  const otpauthUri = generateURI({
    issuer: 'SEEHAT Pakistan',
    label,
    secret,
  });
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri);

  return {
    qrCodeDataUrl,
    manualSecret: secret,
  };
};

/**
 * Controller: Role-Aware User Login with Admin Google Authenticator 2FA (SRS FR-01, SDS ALG-01)
 * POST /api/auth/login
 */
exports.login = async (req, res) => {
  const { identifier, username, email, password, expectedRole, otp } = req.body;
  const ipAddress = req.ip || req.connection?.remoteAddress;

  try {
    const rawInput = (identifier || username || email || '').toString().trim();
    if (!rawInput || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email or username and password are required.',
      });
    }

    const lowerInput = rawInput.toLowerCase();
    const cleanUsername = lowerInput.replace(/^@/, '');

    const user = await User.findOne({
      $or: [{ username: cleanUsername }, { email: lowerInput }],
    })
      .select('+twoFactorSecret +twoFactorPendingSecret')
      .populate('role');

    if (!user) {
      await AuditLog.create({
        username: rawInput,
        action: 'USER_LOGIN',
        details: 'Failed login attempt - User not found',
        status: 'FAILURE',
        ipAddress,
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid email/username or password.',
      });
    }

    if (user.accountStatus !== 'active') {
      await AuditLog.create({
        userId: user._id,
        username: user.username,
        action: 'USER_LOGIN',
        details: `Login blocked - Account is ${user.accountStatus}`,
        status: 'WARNING',
        ipAddress,
      });
      return res.status(403).json({
        success: false,
        message: `Account is ${user.accountStatus}. Please contact the administrator.`,
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      await AuditLog.create({
        userId: user._id,
        username: user.username,
        action: 'USER_LOGIN',
        details: 'Failed login attempt - Incorrect password',
        status: 'FAILURE',
        ipAddress,
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid email/username or password.',
      });
    }

    const roleName = user.role ? user.role.roleName : 'unknown';

    // Role Mismatch Protection: Backend verifies portal matches database role
    if (expectedRole) {
      const normalizedExpected = expectedRole.toString().toLowerCase().trim().replace(/-/g, '_');
      if (roleName !== normalizedExpected) {
        await AuditLog.create({
          userId: user._id,
          username: user.username,
          action: 'ROLE_MISMATCH_LOGIN',
          details: `Blocked role mismatch: '${user.username}' (role: '${roleName}') attempted login via '${normalizedExpected}' portal`,
          status: 'WARNING',
          ipAddress,
        });
        return res.status(403).json({
          success: false,
          code: 'ROLE_MISMATCH',
          message: `Access denied: Your account is registered as '${user.role?.displayName || roleName}'. Please sign in through the matching role portal.`,
        });
      }
    }

    // Mandatory Google Authenticator 2FA for Administrator role
    if (roleName === 'administrator') {
      if (user.twoFactorEnabled && user.twoFactorSecret) {
        if (!otp || !String(otp).trim()) {
          return res.status(401).json({
            success: false,
            requiresTwoFactor: true,
            code: 'OTP_REQUIRED',
            message: 'A 6-digit Google Authenticator OTP is required for Administrator login.',
          });
        }

        if (!verifyTotpCode(user.twoFactorSecret, otp)) {
          await AuditLog.create({
            userId: user._id,
            username: user.username,
            action: 'ADMIN_2FA_FAILED',
            details: 'Administrator login failed - Invalid Google Authenticator OTP',
            status: 'FAILURE',
            ipAddress,
          });
          return res.status(401).json({
            success: false,
            requiresTwoFactor: true,
            code: 'INVALID_OTP',
            message: 'Invalid Google Authenticator 6-digit OTP code.',
          });
        }
      } else {
        // First-time Google Authenticator enrollment required before granting Admin Dashboard access
        const cleanOtp = String(otp || '').replace(/\s+/g, '');
        if (cleanOtp && user.twoFactorPendingSecret && verifyTotpCode(user.twoFactorPendingSecret, cleanOtp)) {
          user.twoFactorSecret = user.twoFactorPendingSecret;
          user.twoFactorPendingSecret = null;
          user.twoFactorEnabled = true;

          await AuditLog.create({
            userId: user._id,
            username: user.username,
            action: 'ADMIN_2FA_ENABLED',
            details: 'Administrator enrolled Google Authenticator 2FA during sign-in',
            status: 'SUCCESS',
            ipAddress,
          });
        } else {
          const enrollment = await prepareTwoFactorEnrollment(user);
          const setupToken = generateSetupToken(user);

          if (cleanOtp) {
            await AuditLog.create({
              userId: user._id,
              username: user.username,
              action: 'ADMIN_2FA_FAILED',
              details: 'Administrator 2FA setup failed - Invalid 6-digit OTP provided',
              status: 'FAILURE',
              ipAddress,
            });
            return res.status(401).json({
              success: false,
              requiresTwoFactorSetup: true,
              setupToken,
              qrCodeDataUrl: enrollment.qrCodeDataUrl,
              manualSecret: enrollment.manualSecret,
              code: 'INVALID_OTP',
              message: 'Invalid Google Authenticator OTP. Scan the QR code and enter the current 6-digit code.',
            });
          }

          return res.status(200).json({
            success: false,
            requiresTwoFactorSetup: true,
            setupToken,
            qrCodeDataUrl: enrollment.qrCodeDataUrl,
            manualSecret: enrollment.manualSecret,
            message: 'Google Authenticator setup is required. Scan the QR code and enter the 6-digit code to access the Admin Dashboard.',
          });
        }
      }
    }

    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user, roleName);

    await AuditLog.create({
      userId: user._id,
      username: user.username,
      action: 'USER_LOGIN',
      details: `Successful login as role '${roleName}'${roleName === 'administrator' ? ' (Google Authenticator 2FA verified)' : ''}`,
      status: 'SUCCESS',
      ipAddress,
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      token,
      user: formatUserPayload(user),
    });
  } catch (error) {
    console.error('[AuthController.login] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during authentication.',
    });
  }
};

/**
 * Controller: Register New Staff Account (Admin Only, SRS FR-02)
 * POST /api/auth/register-staff
 */
exports.registerStaff = async (req, res) => {
  const { username, fullName, email, password, roleName, department, customPermissions } = req.body;

  try {
    const existingUser = await User.findOne({ username: username.toLowerCase().trim() });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: `Username '${username}' is already registered.`,
      });
    }

    const role = await Role.findOne({ roleName: roleName.toLowerCase().trim() });
    if (!role) {
      return res.status(400).json({
        success: false,
        message: `Specified role '${roleName}' does not exist.`,
      });
    }

    const passwordHash = await User.hashPassword(password);

    const newUser = await User.create({
      username: username.toLowerCase().trim(),
      fullName: fullName.trim(),
      email: email ? email.toLowerCase().trim() : undefined,
      passwordHash,
      role: role._id,
      customPermissions: Array.isArray(customPermissions) ? customPermissions : undefined,
      department: department || 'General',
      accountStatus: 'active',
    });

    await newUser.populate('role');

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'STAFF_REGISTERED',
      details: `Created new staff account: ${newUser.username} (${role.roleName})`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: 'Staff account created successfully.',
      user: {
        id: newUser._id,
        username: newUser.username,
        fullName: newUser.fullName,
        email: newUser.email,
        role: role.roleName,
        roleDisplayName: role.displayName,
        permissions: newUser.getEffectivePermissions(),
        department: newUser.department,
        accountStatus: newUser.accountStatus,
      },
    });
  } catch (error) {
    console.error('[AuthController.registerStaff] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error while creating staff account.',
    });
  }
};

/**
 * Controller: Get All Staff Users (Admin Only, SRS FR-02)
 * GET /api/auth/users
 */
exports.getAllUsers = async (req, res) => {
  try {
    const { role, status, search } = req.query;
    const filter = {};

    if (status && ['active', 'inactive', 'locked'].includes(status)) {
      filter.accountStatus = status;
    }

    if (search) {
      const regex = new RegExp(search.trim(), 'i');
      filter.$or = [{ username: regex }, { fullName: regex }, { department: regex }];
    }

    let users = await User.find(filter)
      .select('-passwordHash -twoFactorSecret -twoFactorPendingSecret')
      .populate('role', 'roleName displayName permissions')
      .sort({ createdAt: -1 });

    if (role) {
      users = users.filter((u) => u.role && u.role.roleName === role.toLowerCase().trim());
    }

    const formatted = users.map((u) => ({
      id: u._id,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      role: u.role?.roleName || 'unknown',
      roleDisplayName: u.role?.displayName || 'Unknown',
      permissions: u.getEffectivePermissions(),
      customPermissions: u.customPermissions,
      department: u.department,
      accountStatus: u.accountStatus,
      lastLogin: u.lastLogin,
      createdAt: u.createdAt,
    }));

    return res.status(200).json({
      success: true,
      count: formatted.length,
      users: formatted,
    });
  } catch (error) {
    console.error('[AuthController.getAllUsers] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving staff accounts.',
    });
  }
};

/**
 * Controller: Update Staff Account Details (Admin Only, SRS FR-02)
 * PUT /api/auth/users/:id
 */
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { fullName, email, roleName, customPermissions, department } = req.body;

    // Security Rule (Requirement 7): Prevent users from changing their own role or permissions
    if (req.user._id.toString() === id.toString() && (roleName !== undefined || customPermissions !== undefined)) {
      await AuditLog.create({
        userId: req.user._id,
        username: req.user.username,
        action: 'PRIVILEGE_ESCALATION_BLOCKED',
        details: `Security violation: User '${req.user.username}' attempted to modify their own role or permissions.`,
        status: 'FAILURE',
        ipAddress: req.ip,
      });
      return res.status(403).json({
        success: false,
        message: 'Security violation: Users cannot change their own role or modify their own permissions.',
      });
    }

    const user = await User.findById(id).populate('role');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Staff account not found.',
      });
    }

    let roleChanged = false;
    if (roleName) {
      const role = await Role.findOne({ roleName: roleName.toLowerCase().trim() });
      if (!role) {
        return res.status(400).json({
          success: false,
          message: `Invalid role '${roleName}'.`,
        });
      }
      user.role = role._id;
      roleChanged = true;
    }

    let customPermissionsChanged = false;
    if (customPermissions !== undefined) {
      user.customPermissions = Array.isArray(customPermissions) ? customPermissions : undefined;
      customPermissionsChanged = true;
    }

    if (fullName) user.fullName = fullName.trim();
    if (email !== undefined) user.email = email ? email.toLowerCase().trim() : undefined;
    if (department) user.department = department.trim();

    await user.save();
    await user.populate('role', 'roleName displayName permissions');

    if (roleChanged || customPermissionsChanged) {
      await AuditLog.create({
        userId: req.user._id,
        username: req.user.username,
        action: 'PERMISSIONS_UPDATED',
        details: `Updated permissions/role for '${user.username}' by '${req.user.username}'`,
        status: 'SUCCESS',
        ipAddress: req.ip,
      });
    } else {
      await AuditLog.create({
        userId: req.user._id,
        username: req.user.username,
        action: 'STAFF_UPDATED',
        details: `Updated staff details: ${user.username} (dept: ${user.department})`,
        status: 'SUCCESS',
        ipAddress: req.ip,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Staff account updated successfully.',
      user: {
        id: user._id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role?.roleName,
        roleDisplayName: user.role?.displayName,
        permissions: user.getEffectivePermissions(),
        department: user.department,
        accountStatus: user.accountStatus,
      },
    });
  } catch (error) {
    console.error('[AuthController.updateUser] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error updating staff account.',
    });
  }
};

/**
 * Controller: Enable / Disable / Lock Staff Account (Admin Only, SRS FR-02)
 * PATCH /api/auth/users/:id/status
 */
exports.updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { accountStatus } = req.body;

    if (!['active', 'inactive', 'locked'].includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status. Must be 'active', 'inactive', or 'locked'.",
      });
    }

    if (id === req.user._id.toString() && accountStatus !== 'active') {
      await AuditLog.create({
        userId: req.user._id,
        username: req.user.username,
        action: 'SECURITY_ALERT',
        details: `Administrator '${req.user.username}' attempted to deactivate/lock their own active account.`,
        status: 'WARNING',
        ipAddress: req.ip,
      });
      return res.status(403).json({
        success: false,
        message: 'Security violation: Administrators cannot disable or lock their own active account.',
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Staff account not found.',
      });
    }

    const previousStatus = user.accountStatus;
    user.accountStatus = accountStatus;
    await user.save();

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'ACCOUNT_STATUS_CHANGED',
      details: `Changed ${user.username} status from '${previousStatus}' to '${accountStatus}'`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: `Account status for '${user.username}' updated to '${accountStatus}'.`,
      user: {
        id: user._id,
        username: user.username,
        accountStatus: user.accountStatus,
      },
    });
  } catch (error) {
    console.error('[AuthController.updateUserStatus] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error updating account status.',
    });
  }
};

/**
 * Controller: Admin Reset Staff Password (Admin Only, SRS FR-02)
 * PATCH /api/auth/users/:id/reset-password
 */
exports.resetUserPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Staff account not found.',
      });
    }

    user.passwordHash = await User.hashPassword(newPassword);
    await user.save();

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'PASSWORD_RESET',
      details: `Administrator reset password for user '${user.username}'`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: `Password for '${user.username}' has been reset successfully.`,
    });
  } catch (error) {
    console.error('[AuthController.resetUserPassword] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error resetting password.',
    });
  }
};

/**
 * Controller: Change Own Password (Any Authenticated User, SRS FR-01/FR-02)
 * PATCH /api/auth/change-password
 */
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      await AuditLog.create({
        userId: user._id,
        username: user.username,
        action: 'PASSWORD_CHANGE',
        details: 'Failed password change attempt - Incorrect current password',
        status: 'FAILURE',
        ipAddress: req.ip,
      });
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    user.passwordHash = await User.hashPassword(newPassword);
    await user.save();

    await AuditLog.create({
      userId: user._id,
      username: user.username,
      action: 'PASSWORD_CHANGE',
      details: 'User changed their own password',
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: 'Your password has been updated successfully.',
    });
  } catch (error) {
    console.error('[AuthController.changePassword] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error changing password.',
    });
  }
};

/**
 * Controller: Get Security Audit Logs (Admin Only, SRS FR-02)
 * GET /api/auth/audit-logs
 */
exports.getAuditLogs = async (req, res) => {
  try {
    const { status, action, limit = 50 } = req.query;
    const filter = {};

    if (status && ['SUCCESS', 'FAILURE', 'WARNING'].includes(status)) {
      filter.status = status;
    }
    if (action) {
      filter.action = action.trim().toUpperCase();
    }

    const logs = await AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .limit(Math.min(parseInt(limit, 10) || 50, 200));

    return res.status(200).json({
      success: true,
      count: logs.length,
      logs,
    });
  } catch (error) {
    console.error('[AuthController.getAuditLogs] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving audit logs.',
    });
  }
};

/**
 * Controller: Get Current Authenticated Profile
 * GET /api/auth/me
 */
exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('role', 'roleName displayName permissions');
    return res.status(200).json({
      success: true,
      user: formatUserPayload(user),
    });
  } catch (error) {
    console.error('[AuthController.getMe] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving user profile.',
    });
  }
};

/**
 * Controller: Verify Initial Administrator Google Authenticator Setup & Issue Session Token
 * POST /api/auth/2fa/verify-setup
 */
exports.verifyTwoFactorSetup = async (req, res) => {
  const { setupToken, otp } = req.body;
  const ipAddress = req.ip || req.connection?.remoteAddress;

  try {
    if (!setupToken || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Setup token and 6-digit Google Authenticator OTP are required.',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(setupToken, getTwoFactorSetupSecret());
    } catch (err) {
      return res.status(401).json({
        success: false,
        message: 'Two-factor setup session has expired. Please sign in again.',
      });
    }

    if (decoded.purpose !== '2fa_setup') {
      return res.status(401).json({
        success: false,
        message: 'Invalid two-factor setup token.',
      });
    }

    const user = await User.findById(decoded.id)
      .select('+twoFactorSecret +twoFactorPendingSecret')
      .populate('role');

    if (!user || user.accountStatus !== 'active') {
      return res.status(403).json({
        success: false,
        message: 'Account is unavailable or inactive.',
      });
    }

    if (user.role?.roleName !== 'administrator') {
      return res.status(403).json({
        success: false,
        message: 'Two-factor enrollment endpoint is restricted to Administrator accounts.',
      });
    }

    const secretToVerify = user.twoFactorPendingSecret || user.twoFactorSecret;
    if (!verifyTotpCode(secretToVerify, otp)) {
      await AuditLog.create({
        userId: user._id,
        username: user.username,
        action: 'ADMIN_2FA_FAILED',
        details: 'Administrator 2FA setup verification failed - Invalid OTP',
        status: 'FAILURE',
        ipAddress,
      });
      return res.status(401).json({
        success: false,
        code: 'INVALID_OTP',
        message: 'Invalid 6-digit Google Authenticator OTP code. Please verify your device time and try again.',
      });
    }

    user.twoFactorSecret = secretToVerify;
    user.twoFactorPendingSecret = null;
    user.twoFactorEnabled = true;
    user.lastLogin = new Date();
    await user.save();

    const token = generateToken(user, user.role.roleName);

    await AuditLog.create({
      userId: user._id,
      username: user.username,
      action: 'ADMIN_2FA_ENABLED',
      details: 'Administrator paired Google Authenticator 2FA and authenticated',
      status: 'SUCCESS',
      ipAddress,
    });

    return res.status(200).json({
      success: true,
      message: 'Google Authenticator 2FA enabled and login verified.',
      token,
      user: formatUserPayload(user),
    });
  } catch (error) {
    console.error('[AuthController.verifyTwoFactorSetup] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error verifying Google Authenticator setup.',
    });
  }
};

/**
 * Controller: Initiate / Rotate Administrator Google Authenticator QR Setup (Authenticated)
 * POST /api/auth/2fa/setup
 */
exports.setupTwoFactor = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('+twoFactorPendingSecret')
      .populate('role');

    if (!user || user.role?.roleName !== 'administrator') {
      return res.status(403).json({
        success: false,
        message: 'Google Authenticator setup is restricted to Administrator accounts.',
      });
    }

    // Generate a fresh pending secret when explicitly reconfiguring
    user.twoFactorPendingSecret = generateSecret();
    await user.save();

    const enrollment = await prepareTwoFactorEnrollment(user);
    return res.status(200).json({
      success: true,
      qrCodeDataUrl: enrollment.qrCodeDataUrl,
      manualSecret: enrollment.manualSecret,
    });
  } catch (error) {
    console.error('[AuthController.setupTwoFactor] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error generating authenticator QR code.',
    });
  }
};

/**
 * Controller: Confirm Reconfigured Administrator Google Authenticator OTP (Authenticated)
 * POST /api/auth/2fa/confirm
 */
exports.confirmTwoFactor = async (req, res) => {
  const { otp } = req.body;
  try {
    const user = await User.findById(req.user._id)
      .select('+twoFactorSecret +twoFactorPendingSecret')
      .populate('role');

    if (!user || user.role?.roleName !== 'administrator') {
      return res.status(403).json({
        success: false,
        message: 'Google Authenticator management is restricted to Administrator accounts.',
      });
    }

    if (!user.twoFactorPendingSecret || !verifyTotpCode(user.twoFactorPendingSecret, otp)) {
      await AuditLog.create({
        userId: user._id,
        username: user.username,
        action: 'ADMIN_2FA_FAILED',
        details: 'Failed attempt to confirm reconfigured Google Authenticator OTP',
        status: 'FAILURE',
        ipAddress: req.ip,
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid 6-digit Google Authenticator OTP code.',
      });
    }

    user.twoFactorSecret = user.twoFactorPendingSecret;
    user.twoFactorPendingSecret = null;
    user.twoFactorEnabled = true;
    await user.save();

    await AuditLog.create({
      userId: user._id,
      username: user.username,
      action: 'ADMIN_2FA_RECONFIGURED',
      details: 'Administrator reconfigured Google Authenticator 2FA secret',
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: 'Google Authenticator 2FA has been updated successfully.',
      user: formatUserPayload(user),
    });
  } catch (error) {
    console.error('[AuthController.confirmTwoFactor] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error confirming Google Authenticator 2FA.',
    });
  }
};

/**
 * Controller: User Logout (Audit Trail)
 * POST /api/auth/logout
 */
exports.logout = async (req, res) => {
  try {
    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'USER_LOGOUT',
      details: 'User logged out',
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
    });
  } catch (error) {
    console.error('[AuthController.logout] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during logout.',
    });
  }
};
