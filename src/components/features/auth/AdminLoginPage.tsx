'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import {
  Lock,
  Mail,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  Loader2,
  UserCheck,
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  Smartphone,
} from 'lucide-react';
import { adminApi } from '@/lib/api';
import { AdminUser } from '@/types/admin';
import QrCodeSvg from '@/components/common/QrCodeSvg';

interface AdminLoginPageProps {
  onLoginSuccess: (user: AdminUser) => void;
}

interface MfaChallengeState {
  mfaToken: string;
  setupRequired: boolean;
  otpauthUrl?: string;
  manualSecret?: string;
}

export default function AdminLoginPage({ onLoginSuccess }: AdminLoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [isInviteMode, setIsInviteMode] = useState(false);
  const [isEmailLocked, setIsEmailLocked] = useState(false);

  // Step 2: Authenticator App (TOTP) 2FA state
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeState | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('invite_token');
      const emailParam = params.get('email');

      if (token) {
        setInviteToken(token);
        setIsInviteMode(true);
        if (emailParam) {
          setEmail(decodeURIComponent(emailParam));
          setIsEmailLocked(true);
        }
      }
    }
  }, []);

  const handleStandardLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const res = await adminApi.login(email.trim(), password);
      if (res.success && res.requires2fa && res.mfaToken) {
        setMfaChallenge({
          mfaToken: res.mfaToken,
          setupRequired: Boolean(res.mfaSetupRequired),
          otpauthUrl: res.otpauthUrl,
          manualSecret: res.manualSecret,
        });
        setTotpCode('');
      } else if (res.success && res.user) {
        onLoginSuccess(res.user);
      } else {
        setError(res.error || 'Invalid administrator credentials');
      }
    } catch {
      setError('Connection to Paydora API server failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge) return;

    const cleanCode = totpCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Please enter the 6-digit code from your authenticator app.');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const res = await adminApi.verify2fa(mfaChallenge.mfaToken, cleanCode);
      if (res.success && res.user) {
        onLoginSuccess(res.user);
      } else {
        setError(res.error || 'Invalid authenticator code.');
      }
    } catch {
      setError('Connection to Paydora API server failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyManualSecret = async () => {
    if (!mfaChallenge?.manualSecret) return;
    try {
      await navigator.clipboard.writeText(mfaChallenge.manualSecret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Email address is required.');
      return;
    }
    if (!password) {
      setError('Please create a secure password.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!inviteToken) {
      setError('Missing invitation token.');
      return;
    }

    setError(null);
    setIsLoading(true);

    try {
      const res = await adminApi.acceptInvite({
        email: email.trim(),
        token: inviteToken,
        password,
        confirm_password: confirmPassword,
        first_name: firstName.trim() || undefined,
        last_name: lastName.trim() || undefined,
      });

      if (res.success && res.user) {
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        onLoginSuccess(res.user);
      } else {
        setError(res.error || 'Failed to accept invitation. The invitation link may have expired.');
      }
    } catch {
      setError('Connection to Paydora API server failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        background: '#f8fafc',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        className="animate-fade-in"
        style={{
          width: '100%',
          maxWidth: isInviteMode || mfaChallenge?.setupRequired ? 460 : 420,
          background: '#ffffff',
          borderRadius: 'var(--r-lg)',
          border: '1px solid #e2e8f0',
          boxShadow: 'none',
          padding: '36px 32px',
          transition: 'max-width 0.2s ease',
        }}
      >
        {/* Brand Header (Updated App Logo) */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
            <Image
              src="/logo-name.png"
              alt="Paydora"
              width={148}
              height={38}
              style={{ height: 36, width: 'auto', objectFit: 'contain' }}
              priority
            />
          </div>

          <h1 style={{ fontSize: 19, fontWeight: 700, color: '#0f172a', margin: 0 }}>
            {isInviteMode
              ? 'Team Member Activation'
              : mfaChallenge
                ? mfaChallenge.setupRequired
                  ? 'Set Up Authenticator App'
                  : 'Two-Factor Authentication'
                : 'Admin Console'}
          </h1>
          <p style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
            {isInviteMode
              ? 'Complete your profile setup to access the Admin Console'
              : mfaChallenge
                ? mfaChallenge.setupRequired
                  ? 'Scan the QR code with Google Authenticator or Authy, then enter the 6-digit code'
                  : `Enter the 6-digit code from your authenticator app for ${email}`
                : 'Operations & Compliance Control Portal'}
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            className="sys-alert-danger animate-fade-in"
            style={{ marginBottom: 18, fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Mode 1: Team Invitation Acceptance */}
        {isInviteMode ? (
          <form onSubmit={handleAcceptInvite} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 5 }}>
                  First Name
                </label>
                <input
                  type="text"
                  placeholder="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  style={{ width: '100%', height: 42, padding: '0 12px', fontSize: 13, borderRadius: 'var(--r-md)', border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 5 }}>
                  Last Name
                </label>
                <input
                  type="text"
                  placeholder="Last name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  style={{ width: '100%', height: 42, padding: '0 12px', fontSize: 13, borderRadius: 'var(--r-md)', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 5 }}>
                Email Address
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="email"
                  required
                  readOnly={isEmailLocked}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{
                    width: '100%',
                    height: 42,
                    paddingLeft: 38,
                    fontSize: 13,
                    borderRadius: 'var(--r-md)',
                    border: '1px solid #cbd5e1',
                    background: isEmailLocked ? '#f8fafc' : '#ffffff',
                    color: isEmailLocked ? '#475569' : '#0f172a',
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 5 }}>
                Create Password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="password"
                  required
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: '100%', height: 42, paddingLeft: 38, fontSize: 13, borderRadius: 'var(--r-md)', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 5 }}>
                Confirm Password
              </label>
              <div style={{ position: 'relative' }}>
                <KeyRound size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="password"
                  required
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  style={{ width: '100%', height: 42, paddingLeft: 38, fontSize: 13, borderRadius: 'var(--r-md)', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="btn-primary"
              style={{ width: '100%', height: 44, justifyContent: 'center', fontSize: 14, fontWeight: 600 }}
            >
              {isLoading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Activating Account...</span>
                </>
              ) : (
                <>
                  <UserCheck size={16} />
                  <span>Activate Account</span>
                </>
              )}
            </button>
          </form>
        ) : mfaChallenge ? (
          /* Mode 2: Step 2 — Authenticator App 6-Digit Code (+ QR Setup if First Time) */
          <form onSubmit={handleVerify2fa} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {mfaChallenge.setupRequired && mfaChallenge.otpauthUrl && (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 'var(--r-md)',
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#1e40af' }}>
                  <Smartphone size={15} />
                  <span>Scan with Google Authenticator, Authy, or 1Password</span>
                </div>

                <div
                  style={{
                    padding: 10,
                    background: '#ffffff',
                    borderRadius: 12,
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <QrCodeSvg value={mfaChallenge.otpauthUrl} size={184} />
                </div>

                {mfaChallenge.manualSecret && (
                  <div style={{ width: '100%' }}>
                    <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4, textAlign: 'center' }}>
                      Or enter setup key manually:
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '8px 12px',
                        borderRadius: 8,
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                      }}
                    >
                      <code style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', letterSpacing: '0.08em', wordBreak: 'break-all' }}>
                        {mfaChallenge.manualSecret.match(/.{1,4}/g)?.join(' ') || mfaChallenge.manualSecret}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyManualSecret}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: copiedSecret ? '#16a34a' : '#2563eb',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        {copiedSecret ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 6 }}>
                6-Digit Authenticator Code
              </label>
              <div style={{ position: 'relative' }}>
                <ShieldCheck
                  size={16}
                  style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
                />
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  required
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  style={{
                    width: '100%',
                    height: 46,
                    paddingLeft: 40,
                    fontSize: 18,
                    fontWeight: 700,
                    letterSpacing: '0.32em',
                    borderRadius: 'var(--r-md)',
                    border: '1.5px solid #cbd5e1',
                    color: '#0f172a',
                  }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || totpCode.length !== 6}
              className="btn-primary"
              style={{ width: '100%', height: 44, justifyContent: 'center', fontSize: 14, fontWeight: 600 }}
            >
              {isLoading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Verifying Code...</span>
                </>
              ) : (
                <>
                  <span>{mfaChallenge.setupRequired ? 'Verify & Activate 2FA' : 'Verify & Sign In'}</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMfaChallenge(null);
                setTotpCode('');
                setError(null);
              }}
              style={{
                background: 'none',
                border: 'none',
                color: '#64748b',
                fontSize: 13,
                fontWeight: 500,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={14} />
              <span>Back to email &amp; password</span>
            </button>
          </form>
        ) : (
          /* Mode 3: Step 1 — Email & Password */
          <form onSubmit={handleStandardLogin} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 6 }}>
                Admin Email
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="email"
                  required
                  placeholder="admin@paydora.africa"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: '100%', height: 44, paddingLeft: 40, fontSize: 13.5, borderRadius: 'var(--r-md)', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 600, color: '#0f172a', display: 'block', marginBottom: 6 }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: '100%', height: 44, paddingLeft: 40, fontSize: 13.5, borderRadius: 'var(--r-md)', border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="btn-primary"
              style={{ width: '100%', height: 44, justifyContent: 'center', fontSize: 14, fontWeight: 600, marginTop: 4 }}
            >
              {isLoading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Verifying credentials...</span>
                </>
              ) : (
                <>
                  <span>Continue to Authenticator</span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
