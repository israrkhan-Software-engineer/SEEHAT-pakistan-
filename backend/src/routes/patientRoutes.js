const express = require('express');
const { body, validationResult } = require('express-validator');
const patientController = require('../controllers/patientController');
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
 * @route   POST /api/patients/register
 * @desc    Register a new patient & generate SEHAT Patient ID (SRS FR-03)
 * @access  Protected (Requires 'register_patient' permission)
 */
router.post(
  '/register',
  verifyToken,
  requirePermission('register_patient'),
  [
    body('cnic').trim().notEmpty().withMessage('CNIC / B-Form number is required'),
    body('fullName').trim().notEmpty().withMessage('Patient full name is required'),
    body('gender').isIn(['Male', 'Female', 'Other']).withMessage('Valid gender is required'),
    body('contactNumber').trim().notEmpty().withMessage('Contact number is required'),
  ],
  handleValidationErrors,
  patientController.registerPatient
);

/**
 * @route   GET /api/patients/search
 * @desc    Search patients by CNIC, SEHAT ID, Name, or Contact
 * @access  Protected (Requires 'search_patient', 'register_patient', or 'view_patient_ehr')
 */
router.get(
  '/search',
  verifyToken,
  requirePermission('search_patient', 'register_patient', 'view_patient_ehr'),
  patientController.searchPatients
);

/**
 * @route   GET /api/patients/:id
 * @desc    Get patient profile by MongoDB ID or SEHAT ID
 * @access  Protected (Requires 'search_patient', 'view_patient_profile', or 'view_patient_ehr')
 */
router.get(
  '/:id',
  verifyToken,
  requirePermission('search_patient', 'view_patient_profile', 'view_patient_ehr'),
  patientController.getPatientById
);

/**
 * @route   PUT /api/patients/:id
 * @desc    Update patient demographic details
 * @access  Protected (Requires 'register_patient' or 'edit_patient')
 */
router.put(
  '/:id',
  verifyToken,
  requirePermission('register_patient', 'edit_patient'),
  patientController.updatePatient
);

module.exports = router;
