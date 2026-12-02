const mongoose = require('mongoose');

const medicalRecordEntrySchema = new mongoose.Schema(
  {
    healthRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthRecord',
      required: true,
      index: true,
    },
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
    entryType: {
      type: String,
      required: [true, 'Entry type is required'],
      enum: [
        'Visit',
        'Diagnosis',
        'Allergy',
        'Treatment',
        'Lab Result',
        'Prescription',
        'Clinical Note',
        'Historical Scan',
      ],
    },
    title: {
      type: String,
      required: [true, 'Entry title is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    recordDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    isDateEstimated: {
      type: Boolean,
      default: false,
    },
    department: {
      type: String,
      trim: true,
      default: 'General Medicine',
    },
    vitals: {
      bloodPressure: { type: String, trim: true },
      temperatureC: { type: Number },
      pulseRate: { type: Number },
      weightKg: { type: Number },
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('MedicalRecordEntry', medicalRecordEntrySchema);
