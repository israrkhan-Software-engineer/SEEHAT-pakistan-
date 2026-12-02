const path = require('path');
const Tesseract = require('tesseract.js');
const Patient = require('../models/Patient');
const HistoricalDocument = require('../models/HistoricalDocument');
const AuditLog = require('../models/AuditLog');

/**
 * Helper: Extract structured hints (dates and numeric lab values) from raw OCR text
 */
function parseStructuredHints(text) {
  const dateMatch = text.match(/\b(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})\b/);
  const reportDate = dateMatch ? dateMatch[0] : '';

  const numericValues = [];
  const lines = text.split('\n');
  const labPattern = /^([A-Za-z\s\(\)\-\/]{2,35})[:\-\s]+(\d+(?:\.\d+)?)\s*([A-Za-z\/%µ0-9\^\.]*)/;

  for (const line of lines) {
    const trimmed = line.trim();
    const match = trimmed.match(labPattern);
    if (match && match[1] && match[2]) {
      const label = match[1].trim();
      // Ignore pure numbers or very short noise
      if (label.length >= 2 && !/^\d+$/.test(label)) {
        numericValues.push({
          label,
          value: match[2],
          unit: (match[3] || '').trim(),
        });
      }
    }
    if (numericValues.length >= 20) break;
  }

  return { reportDate, numericValues };
}

/**
 * Helper: Execute Tesseract OCR on an image file
 */
async function runOcrExtraction(filePath, mimeType) {
  if (!mimeType || !mimeType.startsWith('image/')) {
    return {
      success: false,
      error: 'Automated OCR currently supports image scans (PNG, JPG, JPEG, BMP, WEBP). PDF retained for manual review.',
    };
  }

  try {
    const result = await Tesseract.recognize(filePath, 'eng');
    const text = (result?.data?.text || '').trim();
    if (!text) {
      return {
        success: false,
        error: 'No readable text could be extracted from the scanned image.',
      };
    }
    return { success: true, text };
  } catch (err) {
    return {
      success: false,
      error: err.message || 'OCR processing failed.',
    };
  }
}

/**
 * Upload historical document & run OCR (SRS FR-04, SDS ALG-03)
 * POST /api/documents/upload
 */
exports.uploadDocument = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No document file uploaded.',
      });
    }

    const { patientId, documentType = 'Lab Report' } = req.body;
    if (!patientId) {
      return res.status(400).json({
        success: false,
        message: 'Patient ID is required to link the historical document.',
      });
    }

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(patientId);
    const patient = isObjectId
      ? await Patient.findById(patientId)
      : await Patient.findOne({ sehatPatientId: patientId.toUpperCase() });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: 'Target patient not found.',
      });
    }

    const doc = await HistoricalDocument.create({
      patientId: patient._id,
      sehatPatientId: patient.sehatPatientId,
      documentType,
      originalFileName: req.file.originalname,
      fileReference: `/uploads/documents/${req.file.filename}`,
      mimeType: req.file.mimetype,
      fileSize: req.file.size,
      ocrStatus: 'OCR Processing',
      uploadedBy: req.user._id,
    });

    // Run OCR extraction
    const absoluteFilePath = path.resolve(req.file.path);
    const ocrResult = await runOcrExtraction(absoluteFilePath, req.file.mimetype);

    if (ocrResult.success) {
      const { reportDate, numericValues } = parseStructuredHints(ocrResult.text);
      doc.ocrStatus = 'Review Required';
      doc.extractedText = ocrResult.text;
      doc.extractedData = { reportDate, numericValues, notes: '' };
    } else {
      doc.ocrStatus = 'OCR Failed';
      doc.ocrError = ocrResult.error;
    }

    await doc.save();

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'DOCUMENT_UPLOADED',
      details: `Uploaded ${documentType} for ${patient.sehatPatientId} (OCR status: ${doc.ocrStatus})`,
      status: ocrResult.success ? 'SUCCESS' : 'WARNING',
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: ocrResult.success
        ? 'Document uploaded and OCR text extracted. Ready for staff review.'
        : 'Document saved, but automated OCR could not extract text. Available for manual review.',
      document: doc,
    });
  } catch (error) {
    console.error('[DocumentController.uploadDocument] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error uploading historical document.',
    });
  }
};

/**
 * Get all historical documents for a patient
 * GET /api/documents/patient/:patientId
 */
exports.getPatientDocuments = async (req, res) => {
  try {
    const { patientId } = req.params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(patientId);
    const filter = isObjectId
      ? { patientId }
      : { sehatPatientId: patientId.toUpperCase() };

    const documents = await HistoricalDocument.find(filter)
      .populate('uploadedBy', 'fullName username')
      .populate('reviewedBy', 'fullName username')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: documents.length,
      documents,
    });
  } catch (error) {
    console.error('[DocumentController.getPatientDocuments] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving patient documents.',
    });
  }
};

/**
 * Staff review & finalize OCR extracted data (SRS FR-04, SDS Section 2.8.5)
 * PATCH /api/documents/:id/review
 */
exports.reviewDocument = async (req, res) => {
  try {
    const { id } = req.params;
    const { extractedText, reportDate, numericValues, notes, markCompleted = true } = req.body;

    const doc = await HistoricalDocument.findById(id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Historical document not found.',
      });
    }

    if (extractedText !== undefined) doc.extractedText = extractedText;
    doc.extractedData = {
      reportDate: reportDate !== undefined ? reportDate : doc.extractedData?.reportDate || '',
      numericValues: numericValues !== undefined ? numericValues : doc.extractedData?.numericValues || [],
      notes: notes !== undefined ? notes : doc.extractedData?.notes || '',
    };
    doc.ocrStatus = markCompleted ? 'Completed' : 'Manual Review';
    doc.reviewedBy = req.user._id;
    doc.reviewedAt = new Date();

    await doc.save();

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'DOCUMENT_REVIEWED',
      details: `Reviewed historical document ${doc._id} for ${doc.sehatPatientId} -> ${doc.ocrStatus}`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: 'Document review saved successfully.',
      document: doc,
    });
  } catch (error) {
    console.error('[DocumentController.reviewDocument] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error reviewing document.',
    });
  }
};
