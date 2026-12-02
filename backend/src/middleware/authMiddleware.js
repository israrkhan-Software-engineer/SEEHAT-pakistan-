const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Role = require('../models/Role');
const AuditLog = require('../models/AuditLog');

/**
 * Middleware: Verify Bearer JWT Token
 */
const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. No authentication token provided.',
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'seehat_pakistan_secure_jwt_secret_key_2026_fyp');

    if (decoded.purpose && decoded.purpose !== 'access') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token type. Full authentication is required.',
      });
    }

    const user = await User.findById(decoded.id).populate('role');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid session. User account no longer exists.',
      });
    }

    if (user.accountStatus !== 'active') {
      return res.status(403).json({
        success: false,
        message: `Account is ${user.accountStatus}. Please contact an administrator.`,
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Authentication token has expired. Please log in again.',
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid or malformed authentication token.',
    });
  }
};

/**
 * Middleware: Require one or more specific roles
 * @param  {...string} allowedRoles - e.g. 'administrator', 'doctor'
 */
const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required before checking permissions.',
      });
    }

    const userRole = req.user.role.roleName;
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Access forbidden: Role '${userRole}' is not authorized for this resource.`,
      });
    }

    next();
  };
};

/**
 * Middleware: Require one or more specific permissions (OR check)
 * User must have at least one of the listed permissions (or super-admin wildcard '*')
 * @param  {...string} requiredPermissions - e.g. 'manage_users', 'register_patient'
 */
const requirePermission = (...requiredPermissions) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required before checking permissions.',
      });
    }

    const hasAccess = req.user.hasAnyPermission(requiredPermissions);

    if (!hasAccess) {
      const roleName = req.user.role?.roleName || 'unassigned';
      try {
        await AuditLog.create({
          userId: req.user._id,
          username: req.user.username,
          action: 'UNAUTHORIZED_ACCESS_ATTEMPT',
          details: `Forbidden: User '${req.user.username}' (role: '${roleName}') lacks permission(s) [${requiredPermissions.join(', ')}] for ${req.method} ${req.originalUrl}`,
          status: 'WARNING',
          ipAddress: req.ip,
        });
      } catch (logErr) {
        console.error('[AuditLog Error]', logErr.message);
      }

      return res.status(403).json({
        success: false,
        message: 'Access forbidden: You do not have permission to access this resource.',
        requiredPermissions,
      });
    }

    next();
  };
};

module.exports = {
  verifyToken,
  requireRole,
  requirePermission,
};
