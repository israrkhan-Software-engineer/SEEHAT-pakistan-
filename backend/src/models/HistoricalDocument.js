const mongoose = require('mongoose');

const historicalDocumentSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    sehatPatientId: {
      type: String,
      required: true,
      index: true,
    },
    documentType: {
      type: String,
      enum: ['Lab Report', 'Prescription', 'Discharge Summary', 'Radiology Report', 'Other'],
      default: 'Lab Report',
    },
    originalFileName: {
      type: String,
      required: true,
    },
    fileReference: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
    },
    fileSize: {
      type: Number,
    },
    ocrStatus: {
      type: String,
      enum: ['Submitted', 'OCR Processing', 'Review Required', 'OCR Failed', 'Manual Review', 'Completed'],
      default: 'Submitted',
    },
    extractedText: {
      type: String,
      default: '',
    },
    extractedData: {
      reportDate: { type: String, default: '' },
      numericValues: [
        {
          label: { type: String, trim: true },
          value: { type: String, trim: true },
          unit: { type: String, trim: true },
        },
      ],
      notes: { type: String, default: '' },
    },
    ocrError: {
      type: String,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('HistoricalDocument', historicalDocumentSchema);
