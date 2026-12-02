import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRoleConfig } from '../config/rolePortalConfig';
import {
  ShieldCheck,
  Lock,
  User,
  AlertCircle,
  ArrowLeft,
  Smartphone,
  QrCode,
  KeyRound,
  Copy,
  Check,
} from 'lucide-react';

export default function RoleLogin() {
  const { roleSlug } = useParams();
  const roleConfig = getRoleConfig(roleSlug);
  const navigate = useNavigate();
  const { isAuthenticated, user, login, verifyTwoFactorSetup } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Two-factor QR enrollment state (for first-time Administrator pairing)
  const [setupData, setSetupData] = useState(null);
  const [setupOtp, setSetupOtp] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  useEffect(() => {
    setError('');
    setOtp('');
    setSetupData(null);
    setSetupOtp('');
  }, [roleSlug]);

  if (!roleConfig) {
    return <Navigate to="/" replace />;
  }

  if (isAuthenticated && user?.role) {
    return <Navigate to={`/dashboard/${user.role}`} replace />;
  }

  const IconComponent = roleConfig.icon;

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const res = await login(
        identifier.trim(),
        password,
        roleConfig.roleName,
        roleConfig.requires2FA ? otp.trim() : ''
      );

      if (res.success && res.user) {
        navigate(`/dashboard/${res.user.role}`, { replace: true });
        return;
      }

      if (res.requiresTwoFactorSetup && res.setupToken) {
        setSetupData({
          setupToken: res.setupToken,
          qrCodeDataUrl: res.qrCodeDataUrl,
          manualSecret: res.manualSecret,
        });
        setError('');
      } else {
        setError(res.message || 'Authentication failed. Please check your credentials.');
      }
    } catch (err) {
      const data = err.response?.data;
      if (data?.requiresTwoFactorSetup && data?.setupToken) {
        setSetupData({
          setupToken: data.setupToken,
          qrCodeDataUrl: data.qrCodeDataUrl,
          manualSecret: data.manualSecret,
        });
      }
      setError(data?.message || 'Unable to sign in. Please verify your credentials and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifySetup = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const res = await verifyTwoFactorSetup(setupData.setupToken, setupOtp.trim());
      if (res.success && res.user) {
        navigate(`/dashboard/${res.user.role}`, { replace: true });
      } else {
        setError(res.message || 'Verification failed.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid 6-digit Google Authenticator OTP.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopySecret = async () => {
    if (!setupData?.manualSecret) return;
    try {
      await navigator.clipboard.writeText(setupData.manualSecret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch (e) {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100">
        {/* Role-Specific Header */}
        <div className={`${roleConfig.headerBg} px-8 py-6 text-white relative`}>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80 hover:text-white mb-4 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Role Portals</span>
          </button>

          <div className="text-center">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-white/15 mb-3 ring-4 ring-white/10">
              <IconComponent className="w-8 h-8 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">{roleConfig.loginTitle}</h1>
            <p className="text-white/80 text-xs mt-1">{roleConfig.subtitle}</p>
          </div>
        </div>

        {/* Body */}
        <div className="p-8">
          {error && (
            <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3 text-red-700 text-sm">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-500 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {setupData ? (
            /* Administrator First-Time Google Authenticator QR Pairing */
            <form onSubmit={handleVerifySetup} className="space-y-4">
              <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl text-center">
                <div className="flex items-center justify-center gap-2 text-purple-900 font-bold text-sm mb-2">
                  <QrCode className="w-4 h-4" />
                  <span>Pair Google Authenticator (2FA)</span>
                </div>
                <p className="text-xs text-purple-800 mb-3">
                  Scan this QR code in your Google Authenticator app, then enter the 6-digit code below to access the Admin Dashboard.
                </p>
                <div className="bg-white p-2 rounded-xl inline-block border border-purple-200 shadow-sm">
                  <img
                    src={setupData.qrCodeDataUrl}
                    alt="Google Authenticator QR Code"
                    className="w-44 h-44 mx-auto"
                  />
                </div>
                <div className="mt-3 text-left bg-white border border-purple-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block text-[10px] font-semibold uppercase text-slate-400">
                      Manual Setup Key
                    </span>
                    <span className="font-mono text-xs text-slate-800 break-all">
                      {setupData.manualSecret}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySecret}
                    className="p-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 flex-shrink-0"
                    title="Copy setup key"
                  >
                    {copiedSecret ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  6-Digit Google Authenticator OTP
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={setupOtp}
                    onChange={(e) => setSetupOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 6-digit OTP"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white transition"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSetupData(null);
                    setSetupOtp('');
                    setError('');
                  }}
                  className="px-4 py-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || setupOtp.length !== 6}
                  className="flex-1 py-2.5 px-4 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isSubmitting ? 'Verifying...' : 'Verify & Access Admin'}</span>
                </button>
              </div>
            </form>
          ) : (
            /* Standard Role Login Form */
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Email or Username
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <User className="w-5 h-5" />
                  </div>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={roleConfig.identifierPlaceholder}
                    className={`w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 ${roleConfig.accentRing} focus:bg-white transition`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-5 h-5" />
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm focus:outline-none focus:ring-2 ${roleConfig.accentRing} focus:bg-white transition`}
                  />
                </div>
              </div>

              {roleConfig.requires2FA && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                    Google Authenticator 6-Digit OTP
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456 (leave blank on 1st setup)"
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-sm tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-slate-700 focus:bg-white transition"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Administrator login requires Google Authenticator 2FA. First-time setup will display your QR code after credential check.
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full mt-2 py-3 px-4 ${roleConfig.buttonBg} text-white font-semibold rounded-lg shadow-md hover:shadow-lg transition duration-150 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isSubmitting ? (
                  <span>Verifying Credentials...</span>
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" />
                    <span>Sign In to {roleConfig.cardTitle} Portal</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-8 py-3 text-center border-t border-slate-100 text-xs text-slate-400">
          SEEHAT Pakistan • Healthcare Management Platform
        </div>
      </div>
    </div>
  );
}
