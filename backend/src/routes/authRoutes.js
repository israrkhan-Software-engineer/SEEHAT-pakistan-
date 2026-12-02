const express = require('express');
const { body, validationResult } = require('express-validator');
const authController = require('../controllers/authController');
const { verifyToken, requireRole, requirePermission } = require('../middleware/authMiddleware');

const router = express.Router();

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map((e) => ({ field: e.path, msg: e.msg })),
    });
  }
  next();
};

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate user & get JWT token (SRS FR-01)
 * @access  Public
 */
router.post(
  '/login',
  [
    body().custom((value, { req }) => {
      const idVal = req.body.identifier || req.body.username || req.body.email;
      if (!idVal || !String(idVal).trim()) {
        throw new Error('Email or username is required');
      }
      return true;
    }),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  handleValidationErrors,
  authController.login
);

/**
 * @route   POST /api/auth/2fa/verify-setup
 * @desc    Verify initial Administrator Google Authenticator QR pairing & issue JWT
 * @access  Public (Requires signed 2FA setupToken)
 */
router.post(
  '/2fa/verify-setup',
  [
    body('setupToken').notEmpty().withMessage('Setup token is required'),
    body('otp').trim().notEmpty().withMessage('6-digit OTP is required'),
  ],
  handleValidationErrors,
  authController.verifyTwoFactorSetup
);

/**
 * @route   POST /api/auth/2fa/setup
 * @desc    Generate new Google Authenticator QR code for logged-in Administrator
 * @access  Protected (Administrator role only)
 */
router.post(
  '/2fa/setup',
  verifyToken,
  requireRole('administrator'),
  authController.setupTwoFactor
);

/**
 * @route   POST /api/auth/2fa/confirm
 * @desc    Confirm reconfigured Google Authenticator OTP for logged-in Administrator
 * @access  Protected (Administrator role only)
 */
router.post(
  '/2fa/confirm',
  verifyToken,
  requireRole('administrator'),
  [body('otp').trim().notEmpty().withMessage('6-digit OTP is required')],
  handleValidationErrors,
  authController.confirmTwoFactor
);

/**
 * @route   POST /api/auth/register-staff
 * @desc    Create new staff account (SRS FR-02)
 * @access  Protected (Requires 'manage_users' permission)
 */
router.post(
  '/register-staff',
  verifyToken,
  requirePermission('manage_users'),
  [
    body('username')
      .trim()
      .isLength({ min: 3 })
      .withMessage('Username must be at least 3 characters'),
    body('fullName').trim().notEmpty().withMessage('Full name is required'),
    body('password')
      .isLength({ min: 6 })
      .withMessage('Password must be at least 6 characters'),
    body('roleName')
      .trim()
      .isIn(['administrator', 'receptionist', 'doctor', 'lab_technician', 'pharmacist'])
      .withMessage('Invalid role specified'),
  ],
  handleValidationErrors,
  authController.registerStaff
);

/**
 * @route   GET /api/auth/users
 * @desc    Get all staff accounts with optional filters (SRS FR-02)
 * @access  Protected (Requires 'manage_users' or 'view_users' permission)
 */
router.get(
  '/users',
  verifyToken,
  requirePermission('manage_users', 'view_users'),
  authController.getAllUsers
);

/**
 * @route   PUT /api/auth/users/:id
 * @desc    Update staff account details (SRS FR-02)
 * @access  Protected (Requires 'manage_users' permission)
 */
router.put(
  '/users/:id',
  verifyToken,
  requirePermission('manage_users'),
  [
    body('fullName').optional().trim().notEmpty().withMessage('Full name cannot be empty'),
    body('roleName')
      .optional()
      .trim()
      .isIn(['administrator', 'receptionist', 'doctor', 'lab_technician', 'pharmacist'])
      .withMessage('Invalid role specified'),
  ],
  handleValidationErrors,
  authController.updateUser
);

/**
 * @route   PATCH /api/auth/users/:id/status
 * @desc    Enable, disable, or lock staff account (SRS FR-02)
 * @access  Protected (Requires 'manage_users' permission)
 */
router.patch(
  '/users/:id/status',
  verifyToken,
  requirePermission('manage_users'),
  [
    body('accountStatus')
      .isIn(['active', 'inactive', 'locked'])
      .withMessage("Status must be 'active', 'inactive', or 'locked'"),
  ],
  handleValidationErrors,
  authController.updateUserStatus
);

/**
 * @route   PATCH /api/auth/users/:id/reset-password
 * @desc    Admin reset staff password (SRS FR-02)
 * @access  Protected (Requires 'manage_users' permission)
 */
router.patch(
  '/users/:id/reset-password',
  verifyToken,
  requirePermission('manage_users'),
  [
    body('newPassword')
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters'),
  ],
  handleValidationErrors,
  authController.resetUserPassword
);

/**
 * @route   PATCH /api/auth/change-password
 * @desc    Change own password
 * @access  Protected
 */
router.patch(
  '/change-password',
  verifyToken,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword')
      .isLength({ min: 6 })
      .withMessage('New password must be at least 6 characters'),
  ],
  handleValidationErrors,
  authController.changePassword
);

/**
 * @route   GET /api/auth/audit-logs
 * @desc    View security audit logs (SRS FR-02)
 * @access  Protected (Requires 'view_audit_logs' permission)
 */
router.get(
  '/audit-logs',
  verifyToken,
  requirePermission('view_audit_logs'),
  authController.getAuditLogs
);

/**
 * @route   GET /api/auth/me
 * @desc    Get current user profile
 * @access  Protected
 */
router.get('/me', verifyToken, authController.getMe);

/**
 * @route   POST /api/auth/logout
 * @desc    Audit logout
 * @access  Protected
 */
router.post('/logout', verifyToken, authController.logout);

module.exports = router;
