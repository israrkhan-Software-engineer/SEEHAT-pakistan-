const { generateSync } = require('otplib');
const User = require('../models/User');

/**
 * Helper for automated backend test suites to authenticate an Administrator
 * through real Google Authenticator TOTP 2FA (without bypassing 2FA),
 * and optionally restore pre-test 2FA state on cleanup.
 */
async function loginWithOptional2FA(runRequest, port, { identifier, password, expectedRole }) {
  const userDoc = await User.findOne({
    $or: [{ username: identifier.toLowerCase().replace(/^@/, '') }, { email: identifier.toLowerCase() }],
  }).select('+twoFactorSecret +twoFactorPendingSecret');

  const snapshot = userDoc
    ? {
        id: userDoc._id,
        twoFactorEnabled: userDoc.twoFactorEnabled,
        twoFactorSecret: userDoc.twoFactorSecret,
        twoFactorPendingSecret: userDoc.twoFactorPendingSecret,
      }
    : null;

  let otp;
  if (userDoc && userDoc.twoFactorEnabled && userDoc.twoFactorSecret) {
    otp = generateSync({ secret: userDoc.twoFactorSecret });
  }

  const loginRes = await runRequest(
    {
      hostname: '127.0.0.1',
      port,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    },
    { identifier, password, expectedRole, otp }
  );

  if (loginRes.status === 200 && loginRes.body.success && loginRes.body.token) {
    return {
      res: loginRes,
      restore: async () => {
        if (snapshot) {
          await User.findByIdAndUpdate(snapshot.id, {
            twoFactorEnabled: snapshot.twoFactorEnabled,
            twoFactorSecret: snapshot.twoFactorSecret,
            twoFactorPendingSecret: snapshot.twoFactorPendingSecret,
          });
        }
      },
    };
  }

  if (loginRes.body && loginRes.body.requiresTwoFactorSetup && loginRes.body.setupToken) {
    const validOtp = generateSync({ secret: loginRes.body.manualSecret });
    const verifyRes = await runRequest(
      {
        hostname: '127.0.0.1',
        port,
        path: '/api/auth/2fa/verify-setup',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      },
      { setupToken: loginRes.body.setupToken, otp: validOtp }
    );

    return {
      res: verifyRes,
      restore: async () => {
        if (snapshot) {
          await User.findByIdAndUpdate(snapshot.id, {
            twoFactorEnabled: snapshot.twoFactorEnabled,
            twoFactorSecret: snapshot.twoFactorSecret,
            twoFactorPendingSecret: snapshot.twoFactorPendingSecret,
          });
        }
      },
    };
  }

  return { res: loginRes, restore: async () => {} };
}

module.exports = { loginWithOptional2FA };
