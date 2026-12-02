import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PORTAL_ROLES } from '../config/rolePortalConfig';
import { HeartPulse, ArrowRight, Lock, ShieldCheck, LogOut } from 'lucide-react';

export default function PortalLanding() {
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-white/10 bg-slate-900/50 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white shadow-lg">
              <HeartPulse className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight leading-none">
                SEEHAT Pakistan
              </h1>
              <p className="text-[11px] text-teal-300 font-medium mt-0.5">
                Hospital Management & Clinical Information Portal
              </p>
            </div>
          </div>

          {isAuthenticated && user ? (
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate(`/dashboard/${user.role}`)}
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold bg-teal-600 hover:bg-teal-500 text-white px-4 py-2 rounded-lg transition shadow-md"
              >
                <span>Go to {user.roleDisplayName || user.role} Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={logout}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium bg-white/10 hover:bg-white/20 text-slate-200 px-3 py-2 rounded-lg transition"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2 text-xs text-teal-200 bg-teal-900/50 border border-teal-700/50 px-3 py-1.5 rounded-full">
              <ShieldCheck className="w-4 h-4 text-teal-400" />
              <span>Role-Based Access Controlled</span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col justify-center">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-teal-300 bg-teal-900/60 border border-teal-700/60 px-3 py-1 rounded-full mb-4">
            <Lock className="w-3.5 h-3.5" />
            Authorized Staff Access
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Select Your Hospital Role Portal
          </h2>
          <p className="text-slate-300 text-sm sm:text-base mt-3">
            Choose your assigned department role below to sign in securely. Access is strictly verified against your hospital credentials and assigned permissions.
          </p>
        </div>

        {/* 5 Role Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {PORTAL_ROLES.map((role) => {
            const IconComponent = role.icon;
            return (
              <button
                key={role.roleName}
                type="button"
                onClick={() => navigate(`/login/${role.slug}`)}
                className={`group text-left bg-white rounded-2xl p-6 shadow-xl border-2 border-transparent ${role.cardHoverBorder} transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between focus:outline-none focus:ring-2 focus:ring-teal-400`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div
                      className={`w-12 h-12 rounded-xl border flex items-center justify-center ${role.iconBg}`}
                    >
                      <IconComponent className="w-6 h-6" />
                    </div>
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${role.badgeClasses}`}
                    >
                      {role.badgeText}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-teal-700 transition">
                    {role.cardTitle}
                  </h3>
                  <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">
                    {role.subtitle}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-sm font-semibold text-teal-700 group-hover:text-teal-800">
                  <span>Open {role.cardTitle} Login</span>
                  <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition" />
                </div>
              </button>
            );
          })}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 py-4 text-center text-xs text-slate-400">
        SEEHAT Pakistan • Healthcare Management Platform
      </footer>
    </div>
  );
}
