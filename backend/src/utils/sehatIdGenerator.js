const Patient = require('../models/Patient');

/**
 * Normalize a 13-digit Pakistani CNIC/B-Form into XXXXX-XXXXXXX-X
 * Returns null if invalid.
 */
function normalizeCnic(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length !== 13) return null;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

/**
 * Generate a collision-free Unique SEHAT Patient ID: SP-YYYYMM-XXXXX
 */
async function generateSehatPatientId() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `SP-${year}${month}-`;

  const lastPatient = await Patient.findOne({
    sehatPatientId: { $regex: `^${prefix}` },
  })
    .sort({ sehatPatientId: -1 })
    .select('sehatPatientId');

  let nextNum = 1;
  if (lastPatient && lastPatient.sehatPatientId) {
    const parts = lastPatient.sehatPatientId.split('-');
    const lastSeq = parseInt(parts[2], 10);
    if (!Number.isNaN(lastSeq)) {
      nextNum = lastSeq + 1;
    }
  }

  return `${prefix}${String(nextNum).padStart(5, '0')}`;
}

module.exports = {
  normalizeCnic,
  generateSehatPatientId,
};
