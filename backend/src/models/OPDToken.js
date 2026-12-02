const mongoose = require('mongoose');

const opdTokenSchema = new mongoose.Schema(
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
    tokenNumber: {
      type: Number,
      required: true,
    },
    tokenDisplay: {
      type: String,
      required: true,
    },
    tokenDate: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      default: 'General Medicine',
    },
    assignedDoctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    presentingSymptoms: {
      type: String,
      trim: true,
      default: '',
    },
    priority: {
      type: String,
      enum: ['Normal', 'Urgent', 'Emergency'],
      default: 'Normal',
    },
    queueStatus: {
      type: String,
      enum: ['Waiting', 'In-Consultation', 'Completed', 'Cancelled'],
      default: 'Waiting',
      index: true,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    calledAt: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('OPDToken', opdTokenSchema);
