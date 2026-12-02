const Patient = require('../models/Patient');
const HealthRecord = require('../models/HealthRecord');
const MedicalRecordEntry = require('../models/MedicalRecordEntry');
const HistoricalDocument = require('../models/HistoricalDocument');
const OPDToken = require('../models/OPDToken');
const AuditLog = require('../models/AuditLog');

/**
 * Resolve patient by MongoDB _id or SEHAT Patient ID
 */
async function resolvePatient(patientId) {
  if (!patientId) return null;
  const isObjectId = /^[0-9a-fA-F]{24}$/.test(patientId);
  return isObjectId
    ? await Patient.findById(patientId)
    : await Patient.findOne({ sehatPatientId: patientId.trim().toUpperCase() });
}

/**
 * Get or initialize HealthRecord for a patient
 */
async function getOrCreateHealthRecord(patient, userId) {
  let record = await HealthRecord.findOne({ patientId: patient._id }).populate(
    'lastUpdatedBy',
    'fullName username'
  );
  if (!record) {
    record = await HealthRecord.create({
      patientId: patient._id,
      sehatPatientId: patient.sehatPatientId,
      lastUpdatedBy: userId,
    });
    await record.populate('lastUpdatedBy', 'fullName username');
  }
  return record;
}

/**
 * Retrieve Patient EHR Profile & Health Summary (SRS FR-06, SDS ALG-05)
 * GET /api/ehr/:patientId
 */
exports.getPatientEHR = async (req, res) => {
  try {
    const patient = await resolvePatient(req.params.patientId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found. Please verify the SEHAT Patient ID.',
      });
    }

    const healthRecord = await getOrCreateHealthRecord(patient, req.user._id);
    const entryCount = await MedicalRecordEntry.countDocuments({ patientId: patient._id });

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'EHR_ACCESSED',
      details: `Accessed EHR for ${patient.sehatPatientId}`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      patient,
      healthRecord,
      entryCount,
    });
  } catch (error) {
    console.error('[EHRController.getPatientEHR] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving Electronic Health Record.',
    });
  }
};

/**
 * Update Patient Health Summary (Allergies, Chronic Conditions, Vitals) (SRS FR-06)
 * PUT /api/ehr/:patientId/summary
 */
exports.updateHealthSummary = async (req, res) => {
  try {
    const patient = await resolvePatient(req.params.patientId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found.',
      });
    }

    const healthRecord = await getOrCreateHealthRecord(patient, req.user._id);

    const {
      allergies,
      chronicConditions,
      currentMedications,
      baselineVitals,
      clinicalSummaryNotes,
    } = req.body;

    if (Array.isArray(allergies)) healthRecord.allergies = allergies.filter(Boolean);
    if (Array.isArray(chronicConditions)) healthRecord.chronicConditions = chronicConditions.filter(Boolean);
    if (Array.isArray(currentMedications)) healthRecord.currentMedications = currentMedications.filter(Boolean);
    if (baselineVitals && typeof baselineVitals === 'object') {
      healthRecord.baselineVitals = {
        ...healthRecord.baselineVitals?.toObject?.(),
        ...baselineVitals,
      };
    }
    if (clinicalSummaryNotes !== undefined) {
      healthRecord.clinicalSummaryNotes = clinicalSummaryNotes.trim();
    }
    healthRecord.lastUpdatedBy = req.user._id;

    await healthRecord.save();
    await healthRecord.populate('lastUpdatedBy', 'fullName username');

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'EHR_SUMMARY_UPDATED',
      details: `Updated health summary for ${patient.sehatPatientId}`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: 'Patient health summary updated successfully.',
      healthRecord,
    });
  } catch (error) {
    console.error('[EHRController.updateHealthSummary] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error updating health summary.',
    });
  }
};

/**
 * Add a Medical Record Entry to Patient EHR (SRS FR-06)
 * POST /api/ehr/:patientId/entries
 */
exports.addMedicalEntry = async (req, res) => {
  try {
    const patient = await resolvePatient(req.params.patientId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found.',
      });
    }

    const healthRecord = await getOrCreateHealthRecord(patient, req.user._id);
    const { entryType, title, description, recordDate, department, vitals } = req.body;

    let parsedDate = null;
    let isDateEstimated = false;
    if (recordDate) {
      const d = new Date(recordDate);
      if (Number.isNaN(d.getTime())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid record date format.',
        });
      }
      parsedDate = d;
    } else {
      parsedDate = new Date();
      isDateEstimated = true;
    }

    const entry = await MedicalRecordEntry.create({
      healthRecordId: healthRecord._id,
      patientId: patient._id,
      sehatPatientId: patient.sehatPatientId,
      entryType,
      title: title.trim(),
      description: description ? description.trim() : '',
      recordDate: parsedDate,
      isDateEstimated,
      department: department || req.user.department || 'General Medicine',
      vitals,
      recordedBy: req.user._id,
    });

    await entry.populate('recordedBy', 'fullName username role');

    await AuditLog.create({
      userId: req.user._id,
      username: req.user.username,
      action: 'EHR_ENTRY_ADDED',
      details: `Added ${entryType} entry ('${entry.title}') for ${patient.sehatPatientId}`,
      status: 'SUCCESS',
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      message: 'Medical record entry added to patient EHR.',
      entry,
    });
  } catch (error) {
    console.error('[EHRController.addMedicalEntry] Error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Internal server error adding medical record entry.',
    });
  }
};

/**
 * Retrieve Chronological Patient Timeline (SRS FR-07, SDS ALG-05)
 * Aggregates MedicalRecordEntries, Reviewed HistoricalDocuments, and OPDToken visits
 * GET /api/ehr/:patientId/timeline?sort=desc|asc&type=...
 */
exports.getChronologicalTimeline = async (req, res) => {
  try {
    const patient = await resolvePatient(req.params.patientId);
    if (!patient) {
      return res.status(404).json({
        success: false,
        message: 'Patient not found.',
      });
    }

    const { sort = 'desc', type } = req.query;

    // 1. Fetch MedicalRecordEntries
    const entries = await MedicalRecordEntry.find({ patientId: patient._id })
      .populate('recordedBy', 'fullName username')
      .lean();

    // 2. Fetch HistoricalDocuments (from Mod-02)
    const docs = await HistoricalDocument.find({ patientId: patient._id })
      .populate('uploadedBy', 'fullName username')
      .populate('reviewedBy', 'fullName username')
      .lean();

    // 3. Fetch OPDTokens (from Mod-02)
    const tokens = await OPDToken.find({ patientId: patient._id })
      .populate('assignedDoctor', 'fullName username')
      .populate('issuedBy', 'fullName username')
      .lean();

    const timeline = [];

    // Normalize MedicalRecordEntries
    for (const e of entries) {
      timeline.push({
        id: e._id,
        source: 'EHR_ENTRY',
        entryType: e.entryType,
        type: e.entryType,
        title: e.title,
        description: e.description,
        department: e.department,
        vitals: e.vitals || null,
        eventDate: e.recordDate || e.createdAt,
        isDateEstimated: e.isDateEstimated || !e.recordDate,
        recordedBy: e.recordedBy ? `${e.recordedBy.fullName} (@${e.recordedBy.username})` : 'Staff',
        createdAt: e.createdAt,
      });
    }

    // Normalize HistoricalDocuments
    for (const d of docs) {
      let parsedDocDate = null;
      let isEstimated = true;
      if (d.extractedData?.reportDate) {
        // Support DD/MM/YYYY or YYYY-MM-DD
        const raw = d.extractedData.reportDate.trim();
        const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        const candidate = dmy ? new Date(`${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`) : new Date(raw);
        if (!Number.isNaN(candidate.getTime())) {
          parsedDocDate = candidate;
          isEstimated = false;
        }
      }

      timeline.push({
        id: d._id,
        source: 'HISTORICAL_DOCUMENT',
        entryType: 'Historical Scan',
        type: 'Historical Scan',
        title: `${d.documentType}: ${d.originalFileName}`,
        description: d.extractedText
          ? d.extractedText.slice(0, 300) + (d.extractedText.length > 300 ? '...' : '')
          : `OCR Status: ${d.ocrStatus}`,
        department: 'Records / Scanning',
        fileReference: d.fileReference,
        ocrStatus: d.ocrStatus,
        eventDate: parsedDocDate || d.createdAt,
        isDateEstimated: isEstimated,
        recordedBy: d.reviewedBy
          ? `Reviewed by ${d.reviewedBy.fullName}`
          : d.uploadedBy
          ? `Uploaded by ${d.uploadedBy.fullName}`
          : 'Front-Desk',
        createdAt: d.createdAt,
      });
    }

    // Normalize OPD Visits
    for (const t of tokens) {
      timeline.push({
        id: t._id,
        source: 'OPD_VISIT',
        entryType: 'Visit',
        type: 'Visit',
        title: `OPD Visit (${t.tokenDisplay}) — ${t.department}`,
        description: t.presentingSymptoms
          ? `Presenting Symptoms: ${t.presentingSymptoms} (Status: ${t.queueStatus})`
          : `OPD Queue Status: ${t.queueStatus}`,
        department: t.department,
        eventDate: t.createdAt,
        isDateEstimated: false,
        recordedBy: t.assignedDoctor
          ? `Assigned: ${t.assignedDoctor.fullName}`
          : t.issuedBy
          ? `Issued by ${t.issuedBy.fullName}`
          : 'Front-Desk',
        createdAt: t.createdAt,
      });
    }

    // Optional entryType filter
    const filtered = type
      ? timeline.filter((item) => (item.entryType || item.type || '').toLowerCase() === type.trim().toLowerCase())
      : timeline;

    // Strict chronological sorting (ALG-05)
    filtered.sort((a, b) => {
      const timeA = new Date(a.eventDate).getTime();
      const timeB = new Date(b.eventDate).getTime();
      return sort === 'asc' ? timeA - timeB : timeB - timeA;
    });

    if (filtered.length === 0) {
      return res.status(200).json({
        success: true,
        sehatPatientId: patient.sehatPatientId,
        hasHistory: false,
        count: 0,
        totalEvents: 0,
        message: 'No medical history entries recorded yet for this patient.',
        timeline: [],
      });
    }

    return res.status(200).json({
      success: true,
      sehatPatientId: patient.sehatPatientId,
      hasHistory: true,
      count: filtered.length,
      totalEvents: filtered.length,
      timeline: filtered,
    });
  } catch (error) {
    console.error('[EHRController.getChronologicalTimeline] Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error retrieving chronological patient timeline.',
    });
  }
};
