const express = require('express');
const { body, validationResult } = require('express-validator');
const ehrController = require('../controllers/ehrController');
const { verifyToken, requirePermission } = require('../middleware/authMiddleware');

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
 * @route   GET /api/ehr/:patientId
 * @desc    Get patient Electronic Health Record & baseline summary (SRS FR-06)
 * @access  Protected (Requires 'view_patient_ehr' permission)
 */
router.get(
  '/:patientId',
  verifyToken,
  requirePermission('view_patient_ehr'),
  ehrController.getPatientEHR
);

/**
 * @route   PUT /api/ehr/:patientId/summary
 * @desc    Update patient baseline health summary (allergies, chronic conditions, vitals)
 * @access  Protected (Requires 'update_ehr_summary' permission)
 */
router.put(
  '/:patientId/summary',
  verifyToken,
  requirePermission('update_ehr_summary'),
  ehrController.updateHealthSummary
);

/**
 * @route   POST /api/ehr/:patientId/entries
 * @desc    Add a dated medical record entry to patient EHR (SRS FR-06)
 * @access  Protected (Requires 'add_ehr_entry' permission)
 */
router.post(
  '/:patientId/entries',
  verifyToken,
  requirePermission('add_ehr_entry'),
  [
    body('entryType')
      .isIn([
        'Visit',
        'Diagnosis',
        'Allergy',
        'Treatment',
        'Lab Result',
        'Prescription',
        'Clinical Note',
        'Historical Scan',
      ])
      .withMessage('Invalid medical entry type'),
    body('title').trim().notEmpty().withMessage('Entry title is required'),
  ],
  handleValidationErrors,
  ehrController.addMedicalEntry
);

/**
 * @route   GET /api/ehr/:patientId/timeline
 * @desc    Get chronological longitudinal patient timeline (SRS FR-07, SDS ALG-05)
 * @access  Protected (Requires 'view_timeline' or 'view_patient_ehr' permission)
 */
router.get(
  '/:patientId/timeline',
  verifyToken,
  requirePermission('view_timeline', 'view_patient_ehr'),
  ehrController.getChronologicalTimeline
);

module.exports = router;
