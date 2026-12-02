import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { KeyRound, Shield, CheckCircle, AlertCircle, User, Smartphone, QrCode } from 'lucide-react';

export default function ProfileSettings() {
  const { user, updateUser } = useAuth();
  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [status, setStatus] = useState({ type: '', message: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Admin 2FA reconfiguration state
  const [twoFaQr, setTwoFaQr] = useState(null);
  const [twoFaOtp, setTwoFaOtp] = useState('');
  const [twoFaStatus, setTwoFaStatus] = useState({ type: '', message: '' });
  const [twoFaBusy, setTwoFaBusy] = useState(false);

  const handleInitTwoFa = async () => {
    setTwoFaStatus({ type: '', message: '' });
    setTwoFaBusy(true);
    try {
      const res = await api.post('/auth/2fa/setup');
      if (res.data.success) {
        setTwoFaQr({
          qrCodeDataUrl: res.data.qrCodeDataUrl,
          manualSecret: res.data.manualSecret,
        });
        setTwoFaOtp('');
      }
    } catch (err) {
      setTwoFaStatus({
        type: 'error',
        message: err.response?.data?.message || 'Failed to generate authenticator QR code.',
      });
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handleConfirmTwoFa = async (e) => {
    e.preventDefault();
    setTwoFaStatus({ type: '', message: '' });
    setTwoFaBusy(true);
    try {
      const res = await api.post('/auth/2fa/confirm', { otp: twoFaOtp.trim() });
      if (res.data.success) {
        setTwoFaStatus({ type: 'success', message: res.data.message });
        setTwoFaQr(null);
        setTwoFaOtp('');
        if (res.data.user && updateUser) {
          updateUser(res.data.user);
        }
      }
    } catch (err) {
      setTwoFaStatus({
        type: 'error',
        message: err.response?.data?.message || 'Invalid 6-digit OTP code.',
      });
    } finally {
      setTwoFaBusy(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setStatus({ type: '', message: '' });

    if (passwords.newPassword !== passwords.confirmPassword) {
      setStatus({ type: 'error', message: 'New passwords do not match.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.patch('/auth/change-password', {
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });
      if (res.data.success) {
        setStatus({ type: 'success', message: res.data.message });
        setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
      }
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Failed to update password.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
        <h2 className="text-xl font-bold text-slate-900">My Profile & Account Security</h2>
        <p className="text-sm text-slate-500 mt-1">
          View your assigned role permissions and update your account password.
        </p>
      </div>

      {(user?.role === 'pharmacist' || user?.role === 'lab_technician') && (
        <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/80 text-blue-900 flex items-start gap-3">
          <Shield className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="text-sm">
            <h4 className="font-semibold text-blue-950">
              {user.role === 'pharmacist' ? 'Hospital Pharmacist Workspace' : 'Laboratory Technician Workspace'}
            </h4>
            <p className="text-blue-800 text-xs mt-0.5">
              In accordance with hospital clinical privacy protocols, Front-Desk registration and clinical health records are restricted for this account role. Your department permissions are configured and will activate when your department portal is enabled.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Info */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800">Account Details</h3>
              <p className="text-xs text-slate-500">Authenticated hospital staff profile</p>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Full Name</span>
              <span className="font-semibold text-slate-800">{user?.fullName}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Username</span>
              <span className="font-mono text-slate-800">{user?.username}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Role</span>
              <span className="font-semibold text-teal-700 uppercase text-xs bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
                {user?.roleDisplayName || user?.role}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-slate-100">
              <span className="text-slate-500">Department</span>
              <span className="font-medium text-slate-800">{user?.department || 'General'}</span>
            </div>
            <div className="pt-2">
              <span className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1.5 mb-2">
                <Shield className="w-3.5 h-3.5 text-teal-600" />
                Assigned Permissions
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(user?.permissions || []).map((perm) => (
                  <span
                    key={perm}
                    className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2 py-1 rounded border border-slate-200"
                  >
                    {perm}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Change Password */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100 mb-5">
            <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800">Change Password</h3>
              <p className="text-xs text-slate-500">Update your login credentials securely</p>
            </div>
          </div>

          {status.message && (
            <div
              className={`mb-4 p-3.5 rounded-xl flex items-center gap-2.5 text-sm ${
                status.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {status.type === 'success' ? (
                <CheckCircle className="w-4 h-4 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
              )}
              <span>{status.message}</span>
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={passwords.currentPassword}
                onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                New Password (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={passwords.newPassword}
                onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={passwords.confirmPassword}
                onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
            >
              {isSubmitting ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      {/* Administrator Google Authenticator 2FA Management */}
      {user?.role === 'administrator' && (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-700">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-800">Google Authenticator (2FA)</h3>
                <p className="text-xs text-slate-500">
                  Required 6-digit TOTP verification for Administrator Portal logins
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span
                className={`text-xs font-bold uppercase px-2.5 py-1 rounded-full border ${
                  user?.twoFactorEnabled
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {user?.twoFactorEnabled ? '2FA Enabled' : 'Setup Pending'}
              </span>
              <button
                type="button"
                onClick={handleInitTwoFa}
                disabled={twoFaBusy}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-900 text-white transition disabled:opacity-50"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{user?.twoFactorEnabled ? 'Rotate Authenticator QR' : 'Pair Authenticator QR'}</span>
              </button>
            </div>
          </div>

          {twoFaStatus.message && (
            <div
              className={`mt-4 p-3.5 rounded-xl flex items-center gap-2.5 text-sm ${
                twoFaStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {twoFaStatus.type === 'success' ? (
                <CheckCircle className="w-4 h-4 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
              )}
              <span>{twoFaStatus.message}</span>
            </div>
          )}

          {twoFaQr && (
            <form onSubmit={handleConfirmTwoFa} className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-6 items-center bg-slate-50 p-5 rounded-xl border border-slate-200">
              <div className="text-center">
                <div className="inline-block bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm">
                  <img src={twoFaQr.qrCodeDataUrl} alt="Admin 2FA QR" className="w-40 h-40" />
                </div>
                <div className="mt-2 text-[11px] font-mono text-slate-600 break-all">
                  Key: {twoFaQr.manualSecret}
                </div>
              </div>
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Scan this QR code with Google Authenticator and enter the generated 6-digit code below to activate the new key.
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={twoFaOtp}
                  onChange={(e) => setTwoFaOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-lg text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTwoFaQr(null)}
                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={twoFaBusy || twoFaOtp.length !== 6}
                    className="px-4 py-2 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {twoFaBusy ? 'Confirming...' : 'Confirm & Save 2FA'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
