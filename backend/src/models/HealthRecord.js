const mongoose = require('mongoose');

const healthRecordSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      unique: true,
      index: true,
    },
    sehatPatientId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    allergies: {
      type: [String],
      default: [],
    },
    chronicConditions: {
      type: [String],
      default: [],
    },
    currentMedications: {
      type: [String],
      default: [],
    },
    baselineVitals: {
      bloodPressure: { type: String, trim: true, default: '' },
      temperatureC: { type: Number },
      pulseRate: { type: Number },
      weightKg: { type: Number },
      heightCm: { type: Number },
    },
    clinicalSummaryNotes: {
      type: String,
      trim: true,
      default: '',
    },
    lastUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('HealthRecord', healthRecordSchema);
