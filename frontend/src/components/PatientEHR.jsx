import React, { useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import {
  Activity,
  Search,
  PlusCircle,
  Calendar,
  AlertTriangle,
  HeartPulse,
  Pill,
  FileText,
  Clock,
  Edit3,
  CheckCircle,
  AlertCircle,
  ArrowUpDown,
  X,
} from 'lucide-react';

export default function PatientEHR() {
  const { user, hasPermission } = useAuth();
  const canEditSummary = hasPermission('update_ehr_summary');
  const canAddEntry = hasPermission('add_ehr_entry');

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [ehrData, setEhrData] = useState(null); // { patient, healthRecord, entryCount }
  const [timeline, setTimeline] = useState([]);
  const [timelineMessage, setTimelineMessage] = useState('');
  const [loadingEHR, setLoadingEHR] = useState(false);

  const [typeFilter, setTypeFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');

  const [status, setStatus] = useState({ type: '', message: '' });

  // Add Entry Modal/Form
  const [showAddEntry, setShowAddEntry] = useState(false);
  const [entryForm, setEntryForm] = useState({
    entryType: 'Diagnosis',
    title: '',
    description: '',
    recordDate: new Date().toISOString().slice(0, 10),
    department: user?.department || 'General Medicine',
    bloodPressure: '',
    temperatureC: '',
    pulseRate: '',
    weightKg: '',
  });

  // Edit Summary Modal
  const [showEditSummary, setShowEditSummary] = useState(false);
  const [summaryForm, setSummaryForm] = useState({
    allergies: '',
    chronicConditions: '',
    currentMedications: '',
    bloodPressure: '',
    temperatureC: '',
    pulseRate: '',
    weightKg: '',
    clinicalSummaryNotes: '',
  });

  const entryTypes = [
    'Visit',
    'Diagnosis',
    'Allergy',
    'Treatment',
    'Lab Result',
    'Prescription',
    'Clinical Note',
    'Historical Scan',
  ];

  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    setSearching(true);
    setStatus({ type: '', message: '' });
    try {
      const res = await api.get('/patients/search', {
        params: searchQuery ? { q: searchQuery } : {},
      });
      if (res.data.success) {
        setSearchResults(res.data.patients);
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to search patients.' });
    } finally {
      setSearching(false);
    }
  };

  const loadPatientEHR = useCallback(async (sehatId, currentSort = sortOrder, currentType = typeFilter) => {
    setLoadingEHR(true);
    setStatus({ type: '', message: '' });
    try {
      const [ehrRes, tlRes] = await Promise.all([
        api.get(`/ehr/${sehatId}`),
        api.get(`/ehr/${sehatId}/timeline`, {
          params: { sort: currentSort, ...(currentType ? { type: currentType } : {}) },
        }),
      ]);

      if (ehrRes.data.success) {
        setEhrData(ehrRes.data);
      }
      if (tlRes.data.success) {
        setTimeline(tlRes.data.timeline || []);
        setTimelineMessage(tlRes.data.message || '');
      }
      setSearchResults([]);
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to load patient EHR.' });
    } finally {
      setLoadingEHR(false);
    }
  }, [sortOrder, typeFilter]);

  const handleFilterChange = (newType, newSort) => {
    setTypeFilter(newType);
    setSortOrder(newSort);
    if (ehrData?.patient?.sehatPatientId) {
      loadPatientEHR(ehrData.patient.sehatPatientId, newSort, newType);
    }
  };

  const openEditSummary = () => {
    const hr = ehrData?.healthRecord || {};
    setSummaryForm({
      allergies: (hr.allergies || []).join(', '),
      chronicConditions: (hr.chronicConditions || []).join(', '),
      currentMedications: (hr.currentMedications || []).join(', '),
      bloodPressure: hr.baselineVitals?.bloodPressure || '',
      temperatureC: hr.baselineVitals?.temperatureC || '',
      pulseRate: hr.baselineVitals?.pulseRate || '',
      weightKg: hr.baselineVitals?.weightKg || '',
      clinicalSummaryNotes: hr.clinicalSummaryNotes || '',
    });
    setShowEditSummary(true);
  };

  const handleSaveSummary = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        allergies: summaryForm.allergies.split(',').map((s) => s.trim()).filter(Boolean),
        chronicConditions: summaryForm.chronicConditions.split(',').map((s) => s.trim()).filter(Boolean),
        currentMedications: summaryForm.currentMedications.split(',').map((s) => s.trim()).filter(Boolean),
        baselineVitals: {
          bloodPressure: summaryForm.bloodPressure,
          temperatureC: summaryForm.temperatureC ? Number(summaryForm.temperatureC) : undefined,
          pulseRate: summaryForm.pulseRate ? Number(summaryForm.pulseRate) : undefined,
          weightKg: summaryForm.weightKg ? Number(summaryForm.weightKg) : undefined,
        },
        clinicalSummaryNotes: summaryForm.clinicalSummaryNotes,
      };
      const res = await api.put(`/ehr/${ehrData.patient.sehatPatientId}/summary`, payload);
      if (res.data.success) {
        setStatus({ type: 'success', message: res.data.message });
        setShowEditSummary(false);
        loadPatientEHR(ehrData.patient.sehatPatientId);
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to update summary.' });
    }
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    try {
      const vitals = {};
      if (entryForm.bloodPressure) vitals.bloodPressure = entryForm.bloodPressure;
      if (entryForm.temperatureC) vitals.temperatureC = Number(entryForm.temperatureC);
      if (entryForm.pulseRate) vitals.pulseRate = Number(entryForm.pulseRate);
      if (entryForm.weightKg) vitals.weightKg = Number(entryForm.weightKg);

      const res = await api.post(`/ehr/${ehrData.patient.sehatPatientId}/entries`, {
        entryType: entryForm.entryType,
        title: entryForm.title,
        description: entryForm.description,
        recordDate: entryForm.recordDate,
        department: entryForm.department,
        vitals: Object.keys(vitals).length > 0 ? vitals : undefined,
      });

      if (res.data.success) {
        setStatus({ type: 'success', message: res.data.message });
        setShowAddEntry(false);
        setEntryForm({
          entryType: 'Diagnosis',
          title: '',
          description: '',
          recordDate: new Date().toISOString().slice(0, 10),
          department: user?.department || 'General Medicine',
          bloodPressure: '',
          temperatureC: '',
          pulseRate: '',
          weightKg: '',
        });
        loadPatientEHR(ehrData.patient.sehatPatientId);
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to add medical entry.' });
    }
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case 'Diagnosis':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'Allergy':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'Treatment':
      case 'Prescription':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Lab Result':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'Historical Scan':
        return 'bg-teal-50 text-teal-800 border-teal-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
              Clinical Department
            </span>
            <h2 className="text-xl font-bold text-slate-900 mt-2">
              Electronic Health Record & Longitudinal Timeline
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Retrieve centralized patient records, clinical history, and chronological multi-department timelines.
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2 w-full lg:w-auto lg:min-w-[380px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SEHAT ID, CNIC, or Name..."
                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl transition"
            >
              {searching ? 'Searching...' : 'Find Patient'}
            </button>
          </form>
        </div>

        {/* Search Results Dropdown Cards */}
        {searchResults.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3">
            {searchResults.map((p) => (
              <button
                key={p._id}
                onClick={() => loadPatientEHR(p.sehatPatientId)}
                className="p-3 rounded-xl border border-slate-200 hover:border-teal-400 bg-slate-50 hover:bg-teal-50/40 text-left transition flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-slate-800 text-sm">{p.fullName}</div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    {p.sehatPatientId} • {p.cnic}
                  </div>
                </div>
                <span className="text-xs font-semibold text-teal-700">Open EHR →</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Status Banner */}
      {status.message && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between text-sm ${
            status.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          <div className="flex items-center gap-3">
            {status.type === 'success' ? (
              <CheckCircle className="w-5 h-5 flex-shrink-0 text-emerald-600" />
            ) : (
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600" />
            )}
            <span>{status.message}</span>
          </div>
          <button onClick={() => setStatus({ type: '', message: '' })} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* EHR Workspace */}
      {loadingEHR ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-500 text-sm">
          Loading Electronic Health Record and Chronological Timeline...
        </div>
      ) : !ehrData ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400 text-sm">
          <Activity className="w-10 h-10 mx-auto mb-3 text-slate-300" />
          Search and select a patient above to view their Electronic Health Record and chronological timeline.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* LEFT: Patient Health Summary */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <span className="font-mono text-xs font-bold bg-teal-100 text-teal-800 px-2.5 py-0.5 rounded border border-teal-200">
                    {ehrData.patient.sehatPatientId}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-2">{ehrData.patient.fullName}</h3>
                  <p className="text-xs text-slate-500">
                    {ehrData.patient.gender}
                    {ehrData.patient.age !== undefined ? ` • ${ehrData.patient.age} yrs` : ''} • Blood:{' '}
                    <strong className="text-red-700">{ehrData.patient.bloodGroup}</strong>
                  </p>
                </div>
                {canEditSummary && (
                  <button
                    onClick={openEditSummary}
                    title="Edit Health Summary"
                    className="p-2 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg border border-slate-200"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Allergies */}
              <div>
                <div className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1.5 mb-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Known Allergies
                </div>
                {ehrData.healthRecord.allergies?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {ehrData.healthRecord.allergies.map((a, i) => (
                      <span key={i} className="text-xs bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full font-medium">
                        {a}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No known allergies recorded.</p>
                )}
              </div>

              {/* Chronic Conditions */}
              <div>
                <div className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1.5 mb-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-red-600" /> Chronic Conditions
                </div>
                {ehrData.healthRecord.chronicConditions?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {ehrData.healthRecord.chronicConditions.map((c, i) => (
                      <span key={i} className="text-xs bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full font-medium">
                        {c}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">None recorded.</p>
                )}
              </div>

              {/* Current Medications */}
              <div>
                <div className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1.5 mb-1.5">
                  <Pill className="w-3.5 h-3.5 text-blue-600" /> Current Medications
                </div>
                {ehrData.healthRecord.currentMedications?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {ehrData.healthRecord.currentMedications.map((m, i) => (
                      <span key={i} className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-medium">
                        {m}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">None recorded.</p>
                )}
              </div>

              {/* Baseline Vitals */}
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs font-bold text-slate-500 uppercase mb-2">Baseline Vitals</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                    <span className="text-slate-400 block">Blood Pressure</span>
                    <span className="font-semibold text-slate-800">
                      {ehrData.healthRecord.baselineVitals?.bloodPressure || '—'}
                    </span>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                    <span className="text-slate-400 block">Pulse Rate</span>
                    <span className="font-semibold text-slate-800">
                      {ehrData.healthRecord.baselineVitals?.pulseRate ? `${ehrData.healthRecord.baselineVitals.pulseRate} bpm` : '—'}
                    </span>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                    <span className="text-slate-400 block">Temp</span>
                    <span className="font-semibold text-slate-800">
                      {ehrData.healthRecord.baselineVitals?.temperatureC ? `${ehrData.healthRecord.baselineVitals.temperatureC} °C` : '—'}
                    </span>
                  </div>
                  <div className="p-2 bg-slate-50 rounded-lg border border-slate-100">
                    <span className="text-slate-400 block">Weight</span>
                    <span className="font-semibold text-slate-800">
                      {ehrData.healthRecord.baselineVitals?.weightKg ? `${ehrData.healthRecord.baselineVitals.weightKg} kg` : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Chronological Patient Timeline */}
          <div className="lg:col-span-8 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-slate-800">Chronological Patient Timeline</h3>
                <span className="text-xs bg-slate-100 text-slate-600 font-semibold px-2 py-0.5 rounded-full">
                  {timeline.length} Events
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={typeFilter}
                  onChange={(e) => handleFilterChange(e.target.value, sortOrder)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                >
                  <option value="">All Event Types</option>
                  {entryTypes.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <button
                  onClick={() => handleFilterChange(typeFilter, sortOrder === 'desc' ? 'asc' : 'desc')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  {sortOrder === 'desc' ? 'Newest First' : 'Oldest First'}
                </button>
                {canAddEntry && (
                  <button
                    onClick={() => setShowAddEntry(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    Add Entry
                  </button>
                )}
              </div>
            </div>

            {timeline.length === 0 ? (
              <div className="py-12 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <FileText className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-medium text-slate-600">
                  {timelineMessage || 'No medical history entries recorded yet for this patient.'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Click "Add Entry" above to record a diagnosis, visit, or clinical note.
                </p>
              </div>
            ) : (
              <div className="relative pl-6 border-l-2 border-teal-200 space-y-5">
                {timeline.map((item) => (
                  <div key={`${item.source}-${item.id}`} className="relative">
                    <span className="absolute -left-[31px] top-1.5 w-3.5 h-3.5 rounded-full bg-teal-600 ring-4 ring-white"></span>
                    <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white transition shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getTypeBadge(item.entryType)}`}>
                            {item.entryType}
                          </span>
                          <span className="text-xs font-semibold text-slate-500">{item.department}</span>
                        </div>
                        <div className="flex items-center gap-1 text-xs text-slate-500">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{new Date(item.eventDate).toLocaleDateString()}</span>
                          {item.isDateEstimated && (
                            <span className="text-[10px] text-amber-600 font-semibold">(Recorded Date)</span>
                          )}
                        </div>
                      </div>

                      <h4 className="font-bold text-slate-800 text-sm">{item.title}</h4>
                      {item.description && (
                        <p className="text-xs text-slate-600 mt-1 whitespace-pre-line">{item.description}</p>
                      )}

                      {item.vitals && (
                        <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                          {item.vitals.bloodPressure && <span className="bg-white px-2 py-0.5 rounded border">BP: {item.vitals.bloodPressure}</span>}
                          {item.vitals.temperatureC && <span className="bg-white px-2 py-0.5 rounded border">Temp: {item.vitals.temperatureC}°C</span>}
                          {item.vitals.pulseRate && <span className="bg-white px-2 py-0.5 rounded border">Pulse: {item.vitals.pulseRate} bpm</span>}
                        </div>
                      )}

                      <div className="mt-2 text-[11px] text-slate-400">
                        {item.recordedBy}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADD ENTRY MODAL */}
      {showAddEntry && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <h3 className="font-bold text-slate-800">Add Medical Record Entry</h3>
              <button onClick={() => setShowAddEntry(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddEntry} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Entry Type</label>
                  <select
                    value={entryForm.entryType}
                    onChange={(e) => setEntryForm({ ...entryForm, entryType: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    {entryTypes.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Record Date</label>
                  <input
                    type="date"
                    value={entryForm.recordDate}
                    onChange={(e) => setEntryForm({ ...entryForm, recordDate: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Title / Summary *</label>
                <input
                  type="text"
                  required
                  value={entryForm.title}
                  onChange={(e) => setEntryForm({ ...entryForm, title: e.target.value })}
                  placeholder="e.g. Type 2 Diabetes Mellitus Follow-up"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Clinical Details / Notes</label>
                <textarea
                  rows="3"
                  value={entryForm.description}
                  onChange={(e) => setEntryForm({ ...entryForm, description: e.target.value })}
                  placeholder="Clinical observations, dosage instructions, or test notes..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="BP (120/80)"
                  value={entryForm.bloodPressure}
                  onChange={(e) => setEntryForm({ ...entryForm, bloodPressure: e.target.value })}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Temp (°C)"
                  value={entryForm.temperatureC}
                  onChange={(e) => setEntryForm({ ...entryForm, temperatureC: e.target.value })}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <input
                  type="number"
                  placeholder="Pulse (bpm)"
                  value={entryForm.pulseRate}
                  onChange={(e) => setEntryForm({ ...entryForm, pulseRate: e.target.value })}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddEntry(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm text-white bg-teal-600 rounded-lg font-semibold">
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT SUMMARY MODAL */}
      {showEditSummary && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl">
            <div className="flex justify-between items-center pb-3 border-b border-slate-100 mb-4">
              <h3 className="font-bold text-slate-800">Update Baseline Health Summary</h3>
              <button onClick={() => setShowEditSummary(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSummary} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Allergies (comma separated)
                </label>
                <input
                  type="text"
                  value={summaryForm.allergies}
                  onChange={(e) => setSummaryForm({ ...summaryForm, allergies: e.target.value })}
                  placeholder="Penicillin, Sulfa drugs"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Chronic Conditions (comma separated)
                </label>
                <input
                  type="text"
                  value={summaryForm.chronicConditions}
                  onChange={(e) => setSummaryForm({ ...summaryForm, chronicConditions: e.target.value })}
                  placeholder="Hypertension, Type 2 Diabetes"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                  Current Medications (comma separated)
                </label>
                <input
                  type="text"
                  value={summaryForm.currentMedications}
                  onChange={(e) => setSummaryForm({ ...summaryForm, currentMedications: e.target.value })}
                  placeholder="Metformin 500mg, Amlodipine 5mg"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="text"
                  placeholder="BP"
                  value={summaryForm.bloodPressure}
                  onChange={(e) => setSummaryForm({ ...summaryForm, bloodPressure: e.target.value })}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Temp °C"
                  value={summaryForm.temperatureC}
                  onChange={(e) => setSummaryForm({ ...summaryForm, temperatureC: e.target.value })}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <input
                  type="number"
                  placeholder="Pulse"
                  value={summaryForm.pulseRate}
                  onChange={(e) => setSummaryForm({ ...summaryForm, pulseRate: e.target.value })}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Weight kg"
                  value={summaryForm.weightKg}
                  onChange={(e) => setSummaryForm({ ...summaryForm, weightKg: e.target.value })}
                  className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowEditSummary(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 text-sm text-white bg-teal-600 rounded-lg font-semibold">
                  Update Summary
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
