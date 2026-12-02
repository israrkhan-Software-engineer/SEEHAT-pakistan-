const Patient = require('../models/Patient');
const OPDToken = require('../models/OPDToken');
const User = require('../models/User');
const Role = require('../models/Role');
const AuditLog = require('../models/AuditLog');

/**
 * Helper: Get YYYY-MM-DD in local time
 */
function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generate an OPD Token & add patient to active queue (SRS FR-05, SDS ALG-04)
 * POST /api/opd/tokens
 */
exports.generateToken = async (req, res) => {
  try {
    const {
      patientId,
      department = 'General Medicine',
      assignedDoctor = null,
      presentingSymptoms = '',
      priority = 'Normal',
    } = req.body;

    if (!patientId) {
      return res.status(400).json({
        success: false,
        message: 'Patient ID is required to generate an OPD token.',
      });
    }

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(patientId);
    const patient = isObjectId
      ? await Patient.findById(patientId)
      : await Patient.findOne({ sehatPatientId: patientId.toUpperCase() });

    if (!patient) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found. Please register the patient first.',
      });
    }

    const tokenDate = getTodayDateString();

    // Check if patient already has an active Waiting / In-Consultation token today in same department
    const existingActive = await OPDToken.findOne({
      patientId: patient._id,
      tokenDate,
      department,
      queueStatus: { $in: ['Waiting', 'In-Consultation'] },
    }).populate('patientId', 'fullName sehatPatientId cnic');

    if (existingActive) {
      return res.status(409).json({
        success: false,
        message: `Patient already has an active token (${existingActive.tokenDisplay}) in ${department}.`,
        existingToken: existingActive,
      });
    }

    // Sequential daily token number
    const lastToken = await OPDToken.findOne({ tokenDate })
      .sort({ tokenNumber: -1 })
      .select('tokenNumber');
    const tokenNumber = lastToken ? lastToken.tokenNumber + 1 : 1;
    const compactDate = tokenDate.replace(/-/g, '');
    const tokenDisplay = `OPD-${compactDate}-${String(tokenNumber).padStart(3, '0')}`;

    const token = await OPDToken.create({
      patientId: patient._id,
      sehatPatientId: patient.sehatPatientId,
      tokenNumber,
      tokenDisplay,
      tokenDate,
      department,
      assignedDoctor: assignedDoctor || null,
      presentingSymptoms: presentingSymptoms.trim(),
      priority,
      queueStatus: 'Waiting',
      issuedBy: req.user._id,
    });

    await token.populate([
      { path: 'patientId', select: 'fullName sehatPatientId cnic gender age contactNumber' },
      { path: 'assignedDoctor', select: 'fullName username department' },
    ]);

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'OPD_TOKEN_ISSUED',
      details: `Issued ${tokenDisplay} for ${patient.sehatPatientId} in ${department}`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: `OPD Token ${tokenDisplay} generated successfully.`,
      token,
    });
  } catch (error) {
    console.error('[OPDController.generateToken] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error generating OPD token.',
    });
  }
};

/**
 * Get OPD Queue (SRS FR-05)
 * GET /api/opd/queue?date=YYYY-MM-DD&department=...&status=...
 */
exports.getQueue = async (req, res) => {
  try {
    const { date, department, status } = req.query;
    const filter = {
      tokenDate: date || getTodayDateString(),
    };

    if (department) filter.department = department;
    if (status) filter.queueStatus = status;

    const tokens = await OPDToken.find(filter)
      .populate('patientId', 'fullName sehatPatientId cnic gender age contactNumber')
      .populate('assignedDoctor', 'fullName username department')
      .sort({ tokenNumber: 1 });

    return res.status(200).json({
      success: true,
      date: filter.tokenDate,
      count: tokens.length,
      tokens,
    });
  } catch (error) {
    console.error('[OPDController.getQueue] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving OPD queue.',
    });
  }
};

/**
 * Update OPD Token Status (Waiting -> In-Consultation -> Completed / Cancelled)
 * PATCH /api/opd/tokens/:id/status
 */
exports.updateTokenStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { queueStatus } = req.body;

    if (!['Waiting', 'In-Consultation', 'Completed', 'Cancelled'].includes(queueStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid queue status.',
      });
    }

    const token = await OPDToken.findById(id);
    if (!token) {
      return res.status(404).json({
        success: false,
        message: 'OPD token not found.',
      });
    }

    token.queueStatus = queueStatus;
    if (queueStatus === 'In-Consultation' && !token.calledAt) {
      token.calledAt = new Date();
    }
    if (queueStatus === 'Completed' && !token.completedAt) {
      token.completedAt = new Date();
    }

    await token.save();
    await token.populate([
      { path: 'patientId', select: 'fullName sehatPatientId cnic gender age contactNumber' },
      { path: 'assignedDoctor', select: 'fullName username department' },
    ]);

    return res.status(200).json({
      success: true,
      message: `Token ${token.tokenDisplay} status updated to '${queueStatus}'.`,
      token,
    });
  } catch (error) {
    console.error('[OPDController.updateTokenStatus] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error updating token status.',
    });
  }
};

/**
 * Reassign OPD Token to another available doctor (SRS UC-03 Alternative Flow)
 * PATCH /api/opd/tokens/:id/reassign
 */
exports.reassignToken = async (req, res) => {
  try {
    const { id } = req.params;
    const { assignedDoctor, department } = req.body;

    const token = await OPDToken.findById(id);
    if (!token) {
      return res.status(404).json({
        success: false,
        message: 'OPD token not found.',
      });
    }

    if (assignedDoctor !== undefined) token.assignedDoctor = assignedDoctor || null;
    if (department) token.department = department;

    await token.save();
    await token.populate([
      { path: 'patientId', select: 'fullName sehatPatientId cnic gender age contactNumber' },
      { path: 'assignedDoctor', select: 'fullName username department' },
    ]);

    return res.status(200).json({
      success: true,
      message: `Token ${token.tokenDisplay} reassigned successfully.`,
      token,
    });
  } catch (error) {
    console.error('[OPDController.reassignToken] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error reassigning token.',
    });
  }
};

/**
 * Get active doctors for OPD token assignment
 * GET /api/opd/doctors
 */
exports.getAvailableDoctors = async (req, res) => {
  try {
    const doctorRole = await Role.findOne({ roleName: 'doctor' });
    if (!doctorRole) {
      return res.status(200).json({ success: true, doctors: [] });
    }

    const doctors = await User.find({ role: doctorRole._id, accountStatus: 'active' })
      .select('fullName username department')
      .sort({ fullName: 1 });

    return res.status(200).json({
      success: true,
      doctors,
    });
  } catch (error) {
    console.error('[OPDController.getAvailableDoctors] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving doctors list.',
    });
  }
};
