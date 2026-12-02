import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import Sidebar from '../components/Sidebar';
import StaffManagement from '../components/StaffManagement';
import FrontDesk from '../components/FrontDesk';
import PatientEHR from '../components/PatientEHR';
import ProfileSettings from '../components/ProfileSettings';
import { ShieldAlert, ArrowRight } from 'lucide-react';

export default function Dashboard() {
  const { roleSlug } = useParams();
  const navigate = useNavigate();
  const { user, hasAnyPermission } = useAuth();

  const normalizedRouteRole = roleSlug ? roleSlug.toLowerCase().trim().replace(/-/g, '_') : null;
  const isRoleMismatch = Boolean(normalizedRouteRole && user?.role && normalizedRouteRole !== user.role);

  const getDefaultTab = () => {
    if (hasAnyPermission(['manage_users', 'view_users', 'view_audit_logs'])) return 'staff-management';
    if (hasAnyPermission(['register_patient', 'generate_token', 'view_opd_queue'])) return 'front-desk';
    if (hasAnyPermission(['view_patient_ehr', 'view_timeline'])) return 'patient-ehr';
    return 'profile-settings';
  };

  const [activeTab, setActiveTab] = useState(getDefaultTab);

  // If user permissions change or login switches, ensure activeTab is permitted
  useEffect(() => {
    if (activeTab === 'staff-management' && !hasAnyPermission(['manage_users', 'view_users', 'view_audit_logs'])) {
      setActiveTab(getDefaultTab());
    } else if (
      activeTab === 'front-desk' &&
      !hasAnyPermission(['register_patient', 'generate_token', 'view_opd_queue'])
    ) {
      setActiveTab(getDefaultTab());
    } else if (activeTab === 'patient-ehr' && !hasAnyPermission(['view_patient_ehr', 'view_timeline'])) {
      setActiveTab(getDefaultTab());
    }
  }, [user]);

  const renderForbidden = (moduleName, requiredPerms) => (
    <div className="bg-white p-12 rounded-2xl shadow-sm border border-rose-200 text-center max-w-xl mx-auto my-12">
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-100 text-rose-600 mb-4">
        <ShieldAlert className="w-8 h-8" />
      </div>
      <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200 inline-block mb-3">
        403 Forbidden
      </span>
      <h3 className="text-xl font-bold text-slate-900">Access Denied</h3>
      <p className="text-slate-500 text-sm mt-2">
        Your account role (<span className="font-semibold text-slate-700 capitalize">{user?.role}</span>) does not have permission to view <span className="font-semibold text-slate-700">{moduleName}</span>.
      </p>
      <div className="mt-4 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
        Required Permission(s): <span className="font-mono text-teal-700">{requiredPerms.join(' or ')}</span>
      </div>
    </div>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'staff-management':
        if (!hasAnyPermission(['manage_users', 'view_users', 'view_audit_logs'])) {
          return renderForbidden('Staff & Security Management', ['manage_users', 'view_audit_logs']);
        }
        return <StaffManagement />;

      case 'front-desk':
        if (!hasAnyPermission(['register_patient', 'generate_token', 'view_opd_queue'])) {
          return renderForbidden('Front-Desk & OPD Flow', ['register_patient', 'generate_token', 'view_opd_queue']);
        }
        return <FrontDesk />;

      case 'patient-ehr':
        if (!hasAnyPermission(['view_patient_ehr', 'view_timeline'])) {
          return renderForbidden('Patient Health Records & Timeline', ['view_patient_ehr', 'view_timeline']);
        }
        return <PatientEHR />;

      case 'profile-settings':
      default:
        return <ProfileSettings />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <Navbar />
      <div className="flex flex-1">
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />
        <main className="flex-1 p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {isRoleMismatch ? (
            <div className="bg-white p-12 rounded-2xl shadow-sm border border-rose-200 text-center max-w-xl mx-auto my-12">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-rose-100 text-rose-600 mb-4">
                <ShieldAlert className="w-8 h-8" />
              </div>
              <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200 inline-block mb-3">
                403 Forbidden
              </span>
              <h3 className="text-xl font-bold text-slate-900">Unauthorized Role Dashboard</h3>
              <p className="text-slate-500 text-sm mt-2">
                Your authenticated role (<span className="font-semibold text-slate-700 capitalize">{user?.roleDisplayName || user?.role}</span>) is not authorized to access the <span className="font-semibold text-slate-700 capitalize">{normalizedRouteRole?.replace('_', ' ')}</span> dashboard.
              </p>
              <button
                type="button"
                onClick={() => navigate(`/dashboard/${user?.role}`, { replace: true })}
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-xl transition shadow-sm"
              >
                <span>Return to Your Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            renderContent()
          )}
        </main>
      </div>
    </div>
  );
}
