const Patient = require('../models/Patient');
const AuditLog = require('../models/AuditLog');
const { normalizeCnic, generateSehatPatientId } = require('../utils/sehatIdGenerator');

/**
 * Register a new patient & generate Unique SEHAT Patient ID (SRS FR-03, SDS ALG-02)
 * POST /api/patients/register
 */
exports.registerPatient = async (req, res) => {
  try {
    const {
      identificationType = 'CNIC',
      cnic,
      fullName,
      guardianName,
      dateOfBirth,
      age,
      gender,
      contactNumber,
      address,
      bloodGroup,
      emergencyContact,
    } = req.body;

    const formattedCnic = normalizeCnic(cnic);
    if (!formattedCnic) {
      return res.status(400).json({
        success: false,
        message: 'Invalid CNIC/B-Form format. Must contain exactly 13 digits (e.g., 35202-1234567-1).',
      });
    }

    // Duplicate check for CNIC and B-Form (Guardian CNIC is permitted for multiple minors)
    if (identificationType === 'CNIC' || identificationType === 'B-Form') {
      const existing = await Patient.findOne({
        cnic: formattedCnic,
        identificationType: { $in: ['CNIC', 'B-Form'] },
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `A patient is already registered with ${identificationType} ${formattedCnic} (SEHAT ID: ${existing.sehatPatientId}).`,
          existingPatient: existing,
        });
      }
    }

    const sehatPatientId = await generateSehatPatientId();

    const patient = await Patient.create({
      sehatPatientId,
      identificationType,
      cnic: formattedCnic,
      fullName: fullName.trim(),
      guardianName: guardianName?.trim(),
      dateOfBirth: dateOfBirth || undefined,
      age: age !== undefined && age !== '' ? Number(age) : undefined,
      gender,
      contactNumber: contactNumber.trim(),
      address: address?.trim(),
      bloodGroup: bloodGroup || 'Unknown',
      emergencyContact,
      registeredBy: req.user._id,
    });

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'PATIENT_REGISTERED',
      details: `Registered patient ${patient.fullName} with SEHAT ID ${patient.sehatPatientId}`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: `Patient registered successfully. SEHAT ID: ${patient.sehatPatientId}`,
      patient,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate patient record detected.',
      });
    }
    console.error('[PatientController.registerPatient] Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error during patient registration.',
    });
  }
};

/**
 * Search patients by CNIC, SEHAT Patient ID, Name, or Phone (SRS FR-03)
 * GET /api/patients/search?q=...&cnic=...&sehatId=...
 */
exports.searchPatients = async (req, res) => {
  try {
    const { q, cnic, sehatId } = req.query;
    const queryConditions = [];

    if (cnic) {
      const normalized = normalizeCnic(cnic);
      queryConditions.push({ cnic: normalized || cnic.trim() });
    }
    if (sehatId) {
      queryConditions.push({ sehatPatientId: new RegExp(`^${sehatId.trim()}$`, 'i') });
    }
    if (q && q.trim()) {
      const term = q.trim();
      const normalized = normalizeCnic(term);
      const regex = new RegExp(term, 'i');
      const orList = [
        { sehatPatientId: regex },
        { fullName: regex },
        { contactNumber: regex },
        { cnic: regex },
      ];
      if (normalized) {
        orList.push({ cnic: normalized });
      }
      queryConditions.push({ $or: orList });
    }

    const filter = queryConditions.length > 0 ? { $and: queryConditions } : {};
    const patients = await Patient.find(filter)
      .sort({ createdAt: -1 })
      .limit(50);

    return res.status(200).json({
      success: true,
      count: patients.length,
      patients,
    });
  } catch (error) {
    console.error('[PatientController.searchPatients] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error searching patients.',
    });
  }
};

/**
 * Get single patient by MongoDB _id or sehatPatientId
 * GET /api/patients/:id
 */
exports.getPatientById = async (req, res) => {
  try {
    const { id } = req.params;
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);
    const patient = isObjectId
      ? await Patient.findById(id)
      : await Patient.findOne({ sehatPatientId: id.toUpperCase() });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: 'Patient record not found.',
      });
    }

    return res.status(200).json({
      success: true,
      patient,
    });
  } catch (error) {
    console.error('[PatientController.getPatientById] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving patient profile.',
    });
  }
};

/**
 * Update patient demographic information
 * PUT /api/patients/:id
 */
exports.updatePatient = async (req, res) => {
  try {
    const { id } = req.params;
    const allowedFields = [
      'fullName',
      'guardianName',
      'dateOfBirth',
      'age',
      'gender',
      'contactNumber',
      'address',
      'bloodGroup',
      'emergencyContact',
    ];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const patient = await Patient.findByIdAndUpdate(id, { $set: updates }, { new: true, runValidators: true });
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: 'Patient record not found.',
      });
    }

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'PATIENT_UPDATED',
      details: `Updated demographics for patient ${patient.sehatPatientId}`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: 'Patient profile updated successfully.',
      patient,
    });
  } catch (error) {
    console.error('[PatientController.updatePatient] Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error updating patient.',
    });
  }
};
