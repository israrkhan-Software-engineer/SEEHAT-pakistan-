const express = require('express');
const path = require('path');
const multer = require('multer');
const documentController = require('../controllers/documentController');
const { verifyToken, requirePermission } = require('../middleware/authMiddleware');

const router = express.Router();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.resolve(__dirname, '../../uploads/documents'));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `doc-${uniqueSuffix}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedMimes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/bmp',
    'application/pdf',
  ];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Unsupported file format. Allowed: JPG, PNG, WEBP, BMP, PDF.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit
});

/**
 * @route   POST /api/documents/upload
 * @desc    Upload scanned historical medical document & run OCR (SRS FR-04)
 * @access  Protected (Requires 'upload_document' permission)
 */
router.post(
  '/upload',
  verifyToken,
  requirePermission('upload_document'),
  upload.single('document'),
  documentController.uploadDocument
);

/**
 * @route   GET /api/documents/patient/:patientId
 * @desc    Get historical documents for a patient
 * @access  Protected (Requires 'view_patient_documents' or 'view_patient_ehr' permission)
 */
router.get(
  '/patient/:patientId',
  verifyToken,
  requirePermission('view_patient_documents', 'view_patient_ehr'),
  documentController.getPatientDocuments
);

/**
 * @route   PATCH /api/documents/:id/review
 * @desc    Review, correct, and finalize OCR extracted data (SRS FR-04)
 * @access  Protected (Requires 'review_document' permission)
 */
router.patch(
  '/:id/review',
  verifyToken,
  requirePermission('review_document'),
  documentController.reviewDocument
);

module.exports = router;
