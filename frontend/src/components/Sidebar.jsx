import React from 'react';
import { useAuth } from '../context/AuthContext';
import {
  Users,
  UserPlus,
  Activity,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';

export default function Sidebar({ activeTab, setActiveTab }) {
  const { user, hasAnyPermission } = useAuth();

  // Navigation items for authorized hospital workspace modules
  const navItems = [
    {
      id: 'staff-management',
      name: 'Staff & Security',
      icon: Users,
      requiredPermissions: ['manage_users', 'view_users', 'view_audit_logs'],
    },
    {
      id: 'front-desk',
      name: 'Front-Desk & OPD',
      icon: UserPlus,
      requiredPermissions: [
        'register_patient',
        'generate_token',
        'view_opd_queue',
      ],
    },
    {
      id: 'patient-ehr',
      name: 'Health Records & Timeline',
      icon: Activity,
      requiredPermissions: ['view_patient_ehr', 'view_timeline'],
    },
    {
      id: 'profile-settings',
      name: 'My Profile & Password',
      icon: KeyRound,
      requiredPermissions: [], // Always available to all authenticated users
    },
  ];

  // RBAC Filter: Strictly hide unauthorized modules from the sidebar for every role (including Admin)
  const visibleNavItems = navItems.filter((item) => {
    if (!item.requiredPermissions || item.requiredPermissions.length === 0) return true;
    return hasAnyPermission(item.requiredPermissions);
  });

  return (
    <aside className="w-64 bg-white border-r border-slate-200 flex flex-col flex-shrink-0 min-h-[calc(100vh-4rem)]">
      <div className="p-4 border-b border-slate-100 flex items-center justify-between">
        <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
          Navigation
        </div>
        <div className="flex items-center gap-1 text-[11px] text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full font-medium">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>RBAC Protected</span>
        </div>
      </div>

      <nav className="p-3 space-y-1.5 flex-1">
        {visibleNavItems.map((item) => {
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-sm font-medium transition duration-150 ${
                isActive
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <item.icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span className="truncate">{item.name}</span>
              </div>
            </button>
          );
        })}
      </nav>

      {/* User Role & Permission Summary Footer */}
      <div className="p-4 bg-slate-50 border-t border-slate-200 m-3 rounded-xl space-y-1.5">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
          <span>Active Role</span>
          <span className="text-teal-700 font-bold capitalize">
            {user?.roleDisplayName || user?.role || 'Staff'}
          </span>
        </div>
        <div className="text-[11px] text-slate-500 truncate">
          {user?.permissions?.includes('*')
            ? 'Super-Admin (Full Access)'
            : `${user?.permissions?.length || 0} permissions granted`}
        </div>
      </div>
    </aside>
  );
}
