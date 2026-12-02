const express = require('express');
const opdController = require('../controllers/opdController');
const { verifyToken, requirePermission } = require('../middleware/authMiddleware');

const router = express.Router();

/**
 * @route   POST /api/opd/tokens
 * @desc    Generate OPD Token for registered patient (SRS FR-05)
 * @access  Protected (Requires 'generate_token' permission)
 */
router.post(
  '/tokens',
  verifyToken,
  requirePermission('generate_token'),
  opdController.generateToken
);

/**
 * @route   GET /api/opd/queue
 * @desc    Get active OPD Queue (SRS FR-05)
 * @access  Protected (Requires 'view_opd_queue' permission)
 */
router.get(
  '/queue',
  verifyToken,
  requirePermission('view_opd_queue'),
  opdController.getQueue
);

/**
 * @route   PATCH /api/opd/tokens/:id/status
 * @desc    Update OPD token queue status
 * @access  Protected (Requires 'manage_opd_queue' permission)
 */
router.patch(
  '/tokens/:id/status',
  verifyToken,
  requirePermission('manage_opd_queue'),
  opdController.updateTokenStatus
);

/**
 * @route   PATCH /api/opd/tokens/:id/reassign
 * @desc    Reassign OPD token to another doctor/department
 * @access  Protected (Requires 'manage_opd_queue' permission)
 */
router.patch(
  '/tokens/:id/reassign',
  verifyToken,
  requirePermission('manage_opd_queue'),
  opdController.reassignToken
);

/**
 * @route   GET /api/opd/doctors
 * @desc    Get active doctors list for token assignment
 * @access  Protected (Requires 'generate_token' or 'view_opd_queue' permission)
 */
router.get(
  '/doctors',
  verifyToken,
  requirePermission('generate_token', 'view_opd_queue'),
  opdController.getAvailableDoctors
);

module.exports = router;
