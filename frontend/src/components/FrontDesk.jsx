import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  UserPlus,
  Search,
  Ticket,
  FileUp,
  CheckCircle,
  AlertCircle,
  RefreshCw,
  Clock,
  FileText,
  X,
  ShieldAlert,
} from 'lucide-react';

export default function FrontDesk() {
  const { hasPermission, hasAnyPermission } = useAuth();
  const [subTab, setSubTab] = useState(() => {
    if (hasAnyPermission(['search_patient', 'register_patient'])) return 'patients';
    if (hasAnyPermission(['generate_token', 'view_opd_queue'])) return 'opd-queue';
    if (hasAnyPermission(['upload_document', 'review_document', 'view_patient_documents'])) return 'documents';
    return 'patients';
  });
  const [status, setStatus] = useState({ type: '', message: '' });

  // Patient Search & Registration State
  const [searchQuery, setSearchQuery] = useState('');
  const [patients, setPatients] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);

  const [regForm, setRegForm] = useState({
    identificationType: 'CNIC',
    cnic: '',
    fullName: '',
    guardianName: '',
    gender: 'Male',
    age: '',
    dateOfBirth: '',
    contactNumber: '',
    bloodGroup: 'Unknown',
    address: '',
  });
  const [registering, setRegistering] = useState(false);

  // OPD Token & Queue State
  const [queue, setQueue] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [tokenForm, setTokenForm] = useState({
    patientId: '',
    department: 'General Medicine',
    assignedDoctor: '',
    presentingSymptoms: '',
    priority: 'Normal',
  });

  // Document Upload & OCR State
  const [docPatientId, setDocPatientId] = useState('');
  const [docType, setDocType] = useState('Lab Report');
  const [docFile, setDocFile] = useState(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [patientDocs, setPatientDocs] = useState([]);
  const [reviewingDoc, setReviewingDoc] = useState(null);

  const departments = [
    'General Medicine',
    'Cardiology',
    'Pediatrics',
    'Gynecology',
    'Orthopedics',
    'ENT',
    'Emergency',
  ];

  const searchPatients = useCallback(async (q = searchQuery) => {
    setSearching(true);
    try {
      const res = await api.get('/patients/search', { params: q ? { q } : {} });
      if (res.data.success) {
        setPatients(res.data.patients);
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to search patients.' });
    } finally {
      setSearching(false);
    }
  }, [searchQuery]);

  const fetchQueueAndDoctors = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const [qRes, dRes] = await Promise.all([api.get('/opd/queue'), api.get('/opd/doctors')]);
      if (qRes.data.success) setQueue(qRes.data.tokens);
      if (dRes.data.success) setDoctors(dRes.data.doctors);
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to load OPD queue.' });
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  const fetchPatientDocs = useCallback(async (pid) => {
    if (!pid) return;
    try {
      const res = await api.get(`/documents/patient/${pid}`);
      if (res.data.success) setPatientDocs(res.data.documents);
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to load documents.' });
    }
  }, []);

  useEffect(() => {
    if (subTab === 'patients') searchPatients('');
    if (subTab === 'opd-queue') fetchQueueAndDoctors();
  }, [subTab, searchPatients, fetchQueueAndDoctors]);

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setStatus({ type: '', message: '' });
    setRegistering(true);
    try {
      const res = await api.post('/patients/register', regForm);
      if (res.data.success) {
        setStatus({ type: 'success', message: res.data.message });
        setSelectedPatient(res.data.patient);
        setRegForm({
          identificationType: 'CNIC',
          cnic: '',
          fullName: '',
          guardianName: '',
          gender: 'Male',
          age: '',
          dateOfBirth: '',
          contactNumber: '',
          bloodGroup: 'Unknown',
          address: '',
        });
        searchPatients('');
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Patient registration failed.' });
    } finally {
      setRegistering(false);
    }
  };

  const handleIssueToken = async (e) => {
    e.preventDefault();
    setStatus({ type: '', message: '' });
    try {
      const res = await api.post('/opd/tokens', tokenForm);
      if (res.data.success) {
        setStatus({ type: 'success', message: res.data.message });
        setTokenForm({
          patientId: '',
          department: 'General Medicine',
          assignedDoctor: '',
          presentingSymptoms: '',
          priority: 'Normal',
        });
        fetchQueueAndDoctors();
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to issue OPD token.' });
    }
  };

  const handleTokenStatus = async (tokenId, queueStatus) => {
    try {
      const res = await api.patch(`/opd/tokens/${tokenId}/status`, { queueStatus });
      if (res.data.success) {
        setStatus({ type: 'success', message: res.data.message });
        fetchQueueAndDoctors();
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to update token status.' });
    }
  };

  const handleDocUpload = async (e) => {
    e.preventDefault();
    if (!docFile || !docPatientId) return;
    setStatus({ type: '', message: '' });
    setUploadingDoc(true);

    try {
      const formData = new FormData();
      formData.append('document', docFile);
      formData.append('patientId', docPatientId);
      formData.append('documentType', docType);

      const res = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        setStatus({ type: 'success', message: res.data.message });
        setDocFile(null);
        fetchPatientDocs(docPatientId);
        setReviewingDoc(res.data.document);
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Document upload failed.' });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSaveDocReview = async (e) => {
    e.preventDefault();
    if (!reviewingDoc) return;
    try {
      const res = await api.patch(`/documents/${reviewingDoc._id}/review`, {
        extractedText: reviewingDoc.extractedText,
        reportDate: reviewingDoc.extractedData?.reportDate || '',
        notes: reviewingDoc.extractedData?.notes || '',
        markCompleted: true,
      });
      if (res.data.success) {
        setStatus({ type: 'success', message: res.data.message });
        setReviewingDoc(null);
        fetchPatientDocs(docPatientId);
      }
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.message || 'Failed to save review.' });
    }
  };

  const selectForToken = (patient) => {
    setSelectedPatient(patient);
    setTokenForm((prev) => ({ ...prev, patientId: patient.sehatPatientId }));
    setSubTab('opd-queue');
  };

  const selectForDocs = (patient) => {
    setSelectedPatient(patient);
    setDocPatientId(patient.sehatPatientId);
    fetchPatientDocs(patient.sehatPatientId);
    setSubTab('documents');
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200">
            Patient Services & Reception
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-2">
            Front-Desk & OPD Flow Management
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            CNIC-based patient registration, Unique SEHAT Patient ID generation, historical OCR scanning, and OPD queue management.
          </p>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap bg-slate-100 p-1 rounded-xl border border-slate-200 self-start">
          {hasAnyPermission(['search_patient', 'register_patient']) && (
            <button
              onClick={() => setSubTab('patients')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                subTab === 'patients' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Search & Register
            </button>
          )}
          {hasAnyPermission(['generate_token', 'view_opd_queue']) && (
            <button
              onClick={() => setSubTab('opd-queue')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                subTab === 'opd-queue' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ticket className="w-4 h-4" />
              OPD Tokens & Queue
            </button>
          )}
          {hasAnyPermission(['upload_document', 'review_document', 'view_patient_documents']) && (
            <button
              onClick={() => setSubTab('documents')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                subTab === 'documents' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileUp className="w-4 h-4" />
              Document OCR
            </button>
          )}
        </div>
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

      {/* TAB 1: PATIENT SEARCH & REGISTRATION */}
      {subTab === 'patients' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Registration Form (Only if register_patient permission) */}
          {hasPermission('register_patient') && (
            <div className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <h3 className="font-bold text-slate-800 mb-1">Register New Patient</h3>
              <p className="text-xs text-slate-500 mb-4 pb-3 border-b border-slate-100">
                Generates a Unique SEHAT Patient ID
              </p>

            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">ID Type</label>
                  <select
                    value={regForm.identificationType}
                    onChange={(e) => setRegForm({ ...regForm, identificationType: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  >
                    <option value="CNIC">CNIC</option>
                    <option value="B-Form">B-Form</option>
                    <option value="Guardian CNIC">Guardian CNIC</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">
                    13-Digit Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={regForm.cnic}
                    onChange={(e) => setRegForm({ ...regForm, cnic: e.target.value })}
                    placeholder="35202-1234567-1"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={regForm.fullName}
                    onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                    placeholder="Muhammad Ali"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Guardian Name</label>
                  <input
                    type="text"
                    value={regForm.guardianName}
                    onChange={(e) => setRegForm({ ...regForm, guardianName: e.target.value })}
                    placeholder="Father / Husband"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Gender *</label>
                  <select
                    value={regForm.gender}
                    onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Age</label>
                  <input
                    type="number"
                    min="0"
                    max="150"
                    value={regForm.age}
                    onChange={(e) => setRegForm({ ...regForm, age: e.target.value })}
                    placeholder="Years"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Blood Group</label>
                  <select
                    value={regForm.bloodGroup}
                    onChange={(e) => setRegForm({ ...regForm, bloodGroup: e.target.value })}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    {['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Contact Number *</label>
                <input
                  type="text"
                  required
                  value={regForm.contactNumber}
                  onChange={(e) => setRegForm({ ...regForm, contactNumber: e.target.value })}
                  placeholder="0300-1234567"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 uppercase mb-1">Address</label>
                <input
                  type="text"
                  value={regForm.address}
                  onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                  placeholder="City / Sector / Street"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={registering}
                className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm rounded-lg shadow-sm transition disabled:opacity-50"
              >
                {registering ? 'Registering Patient...' : 'Register & Generate SEHAT ID'}
              </button>
            </form>
          </div>
          )}

          {/* Search & Patient Directory */}
          <div className={`${hasPermission('register_patient') ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col`}>
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && searchPatients(searchQuery)}
                  placeholder="Search by CNIC, SEHAT ID (SP-...), Name, or Phone..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <button
                onClick={() => searchPatients(searchQuery)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg transition"
              >
                {searching ? 'Searching...' : 'Search'}
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto max-h-[540px]">
              {patients.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  No registered patients match your search.
                </div>
              ) : (
                patients.map((p) => (
                  <div
                    key={p._id}
                    className="p-4 rounded-xl border border-slate-200 hover:border-teal-300 bg-slate-50/50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold bg-teal-100 text-teal-800 px-2.5 py-0.5 rounded-md border border-teal-200">
                          {p.sehatPatientId}
                        </span>
                        <span className="font-bold text-slate-800">{p.fullName}</span>
                        <span className="text-xs text-slate-500">
                          ({p.gender}{p.age !== undefined ? `, ${p.age} yrs` : ''})
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1.5 space-x-3">
                        <span><strong>{p.identificationType}:</strong> <span className="font-mono">{p.cnic}</span></span>
                        <span>•</span>
                        <span><strong>Phone:</strong> {p.contactNumber}</span>
                        {p.bloodGroup !== 'Unknown' && (
                          <>
                            <span>•</span>
                            <span className="text-red-700 font-semibold">{p.bloodGroup}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {hasPermission('generate_token') && (
                        <button
                          onClick={() => selectForToken(p)}
                          className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition"
                        >
                          Issue Token
                        </button>
                      )}
                      {hasAnyPermission(['upload_document', 'review_document', 'view_patient_documents']) && (
                        <button
                          onClick={() => selectForDocs(p)}
                          className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold rounded-lg transition"
                        >
                          Scan / OCR
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: OPD TOKEN & LIVE QUEUE */}
      {subTab === 'opd-queue' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {hasPermission('generate_token') && (
            <div className="lg:col-span-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <h3 className="font-bold text-slate-800 mb-1">Issue OPD Token</h3>
              <p className="text-xs text-slate-500 mb-4 pb-3 border-b border-slate-100">
                Assign patient to department OPD queue
              </p>
              <form onSubmit={handleIssueToken} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    SEHAT Patient ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={tokenForm.patientId}
                    onChange={(e) => setTokenForm({ ...tokenForm, patientId: e.target.value })}
                    placeholder="SP-202611-00001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Department</label>
                  <select
                    value={tokenForm.department}
                    onChange={(e) => setTokenForm({ ...tokenForm, department: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    Assign Doctor (Optional)
                  </label>
                  <select
                    value={tokenForm.assignedDoctor}
                    onChange={(e) => setTokenForm({ ...tokenForm, assignedDoctor: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="">-- Any Available Doctor --</option>
                    {doctors.map((doc) => (
                      <option key={doc._id} value={doc._id}>
                        {doc.fullName} ({doc.department})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Priority</label>
                  <select
                    value={tokenForm.priority}
                    onChange={(e) => setTokenForm({ ...tokenForm, priority: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="Normal">Normal</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Emergency">Emergency</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    Presenting Symptoms
                  </label>
                  <textarea
                    rows="2"
                    value={tokenForm.presentingSymptoms}
                    onChange={(e) => setTokenForm({ ...tokenForm, presentingSymptoms: e.target.value })}
                    placeholder="Fever, cough, blood pressure check..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm rounded-lg shadow-sm transition"
                >
                  Generate OPD Token
                </button>
              </form>
            </div>
          )}

          <div className={`${hasPermission('generate_token') ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden`}>
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-teal-600" />
                <h3 className="font-bold text-slate-800">Today's Live OPD Queue</h3>
              </div>
              <button
                onClick={fetchQueueAndDoctors}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingQueue ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-4">Token</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Department / Doctor</th>
                    <th className="py-3 px-4">Status</th>
                    {hasPermission('manage_opd_queue') && (
                      <th className="py-3 px-4 text-right">Queue Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {queue.length === 0 ? (
                    <tr>
                      <td colSpan={hasPermission('manage_opd_queue') ? 5 : 4} className="py-8 text-center text-slate-400">
                        No OPD tokens issued today yet.
                      </td>
                    </tr>
                  ) : (
                    queue.map((t) => (
                      <tr key={t._id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-4">
                          <div className="font-mono font-bold text-teal-800">{t.tokenDisplay}</div>
                          {t.priority !== 'Normal' && (
                            <span className="text-[10px] font-bold text-red-600 uppercase">{t.priority}</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800">{t.patientId?.fullName}</div>
                          <div className="font-mono text-[11px] text-slate-500">{t.sehatPatientId}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-700">{t.department}</div>
                          <div className="text-[11px] text-slate-400">
                            {t.assignedDoctor ? t.assignedDoctor.fullName : 'Unassigned'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                              t.queueStatus === 'Waiting'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : t.queueStatus === 'In-Consultation'
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : t.queueStatus === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {t.queueStatus}
                          </span>
                        </td>
                        {hasPermission('manage_opd_queue') && (
                          <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            {t.queueStatus === 'Waiting' && (
                              <button
                                onClick={() => handleTokenStatus(t._id, 'In-Consultation')}
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-semibold"
                              >
                                Call Patient
                              </button>
                            )}
                            {t.queueStatus === 'In-Consultation' && (
                              <button
                                onClick={() => handleTokenStatus(t._id, 'Completed')}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold"
                              >
                                Complete
                              </button>
                            )}
                            {(t.queueStatus === 'Waiting' || t.queueStatus === 'In-Consultation') && (
                              <button
                                onClick={() => handleTokenStatus(t._id, 'Cancelled')}
                                className="px-2.5 py-1 bg-slate-200 hover:bg-red-100 text-slate-700 hover:text-red-700 rounded text-[11px] font-semibold"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HISTORICAL DOCUMENT UPLOAD & OCR REVIEW */}
      {subTab === 'documents' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {hasPermission('upload_document') && (
            <div className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <h3 className="font-bold text-slate-800 mb-1">Scan / Upload Historical Report</h3>
              <p className="text-xs text-slate-500 mb-4 pb-3 border-b border-slate-100">
                Extracts text & numeric diagnostic values via OCR
              </p>
              <form onSubmit={handleDocUpload} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    SEHAT Patient ID *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={docPatientId}
                      onChange={(e) => setDocPatientId(e.target.value)}
                      placeholder="SP-202611-00001"
                      className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => fetchPatientDocs(docPatientId)}
                      className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
                    >
                      Load
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Document Type</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  >
                    <option value="Lab Report">Lab Report</option>
                    <option value="Prescription">Prescription</option>
                    <option value="Discharge Summary">Discharge Summary</option>
                    <option value="Radiology Report">Radiology Report</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    Scanned File (PNG, JPG, PDF) *
                  </label>
                  <input
                    type="file"
                    required
                    accept="image/*,.pdf"
                    onChange={(e) => setDocFile(e.target.files[0])}
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={uploadingDoc}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm rounded-lg shadow-sm transition disabled:opacity-50"
                >
                  {uploadingDoc ? 'Uploading & Running OCR...' : 'Upload & Extract Text'}
                </button>
              </form>
            </div>
          )}

          <div className={`${hasPermission('upload_document') ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4`}>
            <h3 className="font-bold text-slate-800 pb-3 border-b border-slate-100">
              Patient Scanned Documents & OCR Review
            </h3>

            {reviewingDoc ? (
              <form onSubmit={handleSaveDocReview} className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-teal-800">
                    Reviewing: {reviewingDoc.originalFileName} ({reviewingDoc.ocrStatus})
                  </span>
                  <button type="button" onClick={() => setReviewingDoc(null)} className="text-slate-400 hover:text-slate-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">Report Date</label>
                  <input
                    type="text"
                    value={reviewingDoc.extractedData?.reportDate || ''}
                    onChange={(e) =>
                      setReviewingDoc({
                        ...reviewingDoc,
                        extractedData: { ...reviewingDoc.extractedData, reportDate: e.target.value },
                      })
                    }
                    placeholder="DD/MM/YYYY"
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 uppercase mb-1">
                    Extracted Text (Verify & Correct)
                  </label>
                  <textarea
                    rows="6"
                    value={reviewingDoc.extractedText || ''}
                    onChange={(e) => setReviewingDoc({ ...reviewingDoc, extractedText: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg"
                >
                  Confirm & Save to Patient Record
                </button>
              </form>
            ) : patientDocs.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-sm">
                Enter a SEHAT Patient ID and click Load (or upload a new document) to view scanned records.
              </div>
            ) : (
              <div className="space-y-3">
                {patientDocs.map((d) => (
                  <div key={d._id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText className="w-5 h-5 text-teal-600 flex-shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-800 truncate">{d.originalFileName}</div>
                        <div className="text-xs text-slate-500">
                          {d.documentType} • <span className="font-semibold">{d.ocrStatus}</span>
                        </div>
                      </div>
                    </div>
                    {hasPermission('review_document') && (
                      <button
                        onClick={() => setReviewingDoc(d)}
                        className="px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 rounded-lg text-xs font-semibold flex-shrink-0"
                      >
                        Review / Edit
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
