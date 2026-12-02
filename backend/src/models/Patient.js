const mongoose = require('mongoose');

const patientSchema = new mongoose.Schema(
  {
    sehatPatientId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    identificationType: {
      type: String,
      enum: ['CNIC', 'B-Form', 'Guardian CNIC'],
      default: 'CNIC',
    },
    cnic: {
      type: String,
      required: [true, 'CNIC / B-Form number is required'],
      index: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: [true, 'Patient full name is required'],
      trim: true,
    },
    guardianName: {
      type: String,
      trim: true,
    },
    dateOfBirth: {
      type: Date,
      validate: {
        validator: function (val) {
          return !val || val <= new Date();
        },
        message: 'Date of birth cannot be in the future',
      },
    },
    age: {
      type: Number,
      min: [0, 'Age cannot be negative'],
      max: [150, 'Invalid age'],
    },
    gender: {
      type: String,
      required: [true, 'Gender is required'],
      enum: ['Male', 'Female', 'Other'],
    },
    contactNumber: {
      type: String,
      required: [true, 'Contact number is required'],
      trim: true,
    },
    address: {
      type: String,
      trim: true,
    },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],
      default: 'Unknown',
    },
    emergencyContact: {
      name: { type: String, trim: true },
      relation: { type: String, trim: true },
      phone: { type: String, trim: true },
    },
    registeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate CNIC or B-Form registrations (Guardian CNIC can be shared by minors)
patientSchema.index(
  { cnic: 1, identificationType: 1 },
  {
    unique: true,
    partialFilterExpression: { identificationType: { $in: ['CNIC', 'B-Form'] } },
  }
);

module.exports = mongoose.model('Patient', patientSchema);
