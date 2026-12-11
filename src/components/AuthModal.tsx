import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { ADMIN_EMAIL } from '../firebase';
import {
  isValidEmailAddress,
  normalizeAuthMethodsConfig,
  resolveActiveEmailAuthMethod,
  validateAuthCodeRequestInput,
  validateAuthCodeVerifyInput,
  validateSignInInput,
  validateSignUpInput,
} from '../utils/authHelpers';

export type AuthModalMode = 'signin' | 'signup' | 'reset';

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  onClose: () => void;
  onOpenAdmin?: () => void;
  onOpenAccount?: () => void;
  onOpenTrackOrder?: () => void;
}

export function AuthModal({
  open,
  initialMode = 'signin',
  onClose,
  onOpenAdmin,
  onOpenAccount,
  onOpenTrackOrder,
}: AuthModalProps) {
  const {
    user,
    storeSettings,
    isAdminCloudSynced,
    signInAdmin,
    signInWithEmail,
    signUpWithEmail,
    requestAuthCode,
    verifyAuthCode,
    sendPasswordReset,
    resendVerification,
    refreshAuthSession,
    signOutAdmin,
  } = useStore();

  const authMethods = normalizeAuthMethodsConfig(storeSettings.authMethods);

  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [preferredEmailMethod, setPreferredEmailMethod] = useState<'password' | 'code'>('password');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // 6-digit verification code flow state
  const [codeSent, setCodeSent] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const activeEmailMethod = resolveActiveEmailAuthMethod(authMethods, preferredEmailMethod);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode === 'reset' && !authMethods.emailPasswordEnabled ? 'signin' : initialMode);
    setCodeSent(false);
    setVerificationCode('');
    setPreviewCode(null);
    setErrorMsg(null);
    setInfoMsg(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, initialMode, onClose, authMethods.emailPasswordEnabled]);

  useEffect(() => {
    if (mode === 'reset' && !authMethods.emailPasswordEnabled) {
      setMode('signin');
    }
  }, [mode, authMethods.emailPasswordEnabled]);

  if (!open) return null;

  const resetCodeFlow = () => {
    setCodeSent(false);
    setVerificationCode('');
    setPreviewCode(null);
  };

  const switchMode = (next: AuthModalMode) => {
    if (next === 'reset' && !authMethods.emailPasswordEnabled) return;
    setMode(next);
    resetCodeFlow();
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const switchEmailMethod = (next: 'password' | 'code') => {
    setPreferredEmailMethod(next);
    resetCodeFlow();
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const validation = validateSignInInput(email, password);
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Please check your credentials.');
      return;
    }

    setSubmitting(true);
    const result = await signInWithEmail(email, password);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Sign-in failed.');
      return;
    }
    setPassword('');
    onClose();
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const validation = validateSignUpInput({
      displayName,
      email,
      password,
      confirmPassword,
    });
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Please check your registration details.');
      return;
    }

    setSubmitting(true);
    const result = await signUpWithEmail(email, password, displayName);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Could not create account.');
      return;
    }
    setPassword('');
    setConfirmPassword('');
    setInfoMsg(
      result.verificationSent
        ? 'Account created! A verification link has been sent to your inbox.'
        : 'Account created and signed in.'
    );
  };

  const handleRequestCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const targetMode: 'signin' | 'signup' = mode === 'signup' ? 'signup' : 'signin';
    const validation = validateAuthCodeRequestInput({
      mode: targetMode,
      email,
      displayName,
    });
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    const result = await requestAuthCode({
      email: email.trim(),
      mode: targetMode,
      displayName: targetMode === 'signup' ? displayName.trim() : undefined,
    });
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Could not send verification code.');
      return;
    }

    setCodeSent(true);
    setVerificationCode('');
    setPreviewCode(result.previewCode ?? null);
    setInfoMsg(
      result.message ||
        `A 6-digit verification code has been sent to ${email.trim()}.`
    );
  };

  const handleVerifyCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const targetMode: 'signin' | 'signup' = mode === 'signup' ? 'signup' : 'signin';
    const validation = validateAuthCodeVerifyInput({
      mode: targetMode,
      email,
      code: verificationCode,
      displayName,
    });
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Please enter the 6-digit verification code.');
      return;
    }

    setSubmitting(true);
    const result = await verifyAuthCode({
      email: email.trim(),
      code: verificationCode.replace(/\s+/g, ''),
      mode: targetMode,
      displayName: targetMode === 'signup' ? displayName.trim() : undefined,
    });
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Verification code could not be verified.');
      return;
    }

    resetCodeFlow();
    onClose();
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !isValidEmailAddress(email)) {
      setErrorMsg('Please enter the email address linked to your account.');
      return;
    }

    setSubmitting(true);
    const result = await sendPasswordReset(email);
    setSubmitting(false);

    if (!result.ok) {
      setErrorMsg(result.error || 'Unable to send reset email.');
      return;
    }
    setInfoMsg(`Password reset instructions sent to ${email.trim()}.`);
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    const result = await signInAdmin({ enforceCustomerToggle: true });
    setSubmitting(false);
    if (result.ok) {
      onClose();
    } else if (result.error) {
      setErrorMsg(result.error);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    const result = await resendVerification();
    setSubmitting(false);
    if (result.ok) {
      setInfoMsg('Verification email sent. Click the link in your email, then press Refresh Status.');
    } else if (result.error) {
      setErrorMsg(result.error);
    }
  };

  const handleRefreshVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    const result = await refreshAuthSession();
    setSubmitting(false);
    if (result.verified) {
      setInfoMsg('Email verified! Your full account access is active.');
    } else {
      setInfoMsg('Still awaiting email confirmation. Please click the verification link in your inbox first.');
    }
  };

  const isAdminEmail =
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const showMethodToggle =
    mode !== 'reset' &&
    authMethods.emailPasswordEnabled &&
    authMethods.emailCodeEnabled;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={user ? 'Your Belvaraw Raw Fashion Hub account' : 'Sign in or create an account'}
    >
      <div
        className="fixed inset-0 bg-black/55 animate-rfh-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[440px] bg-white border border-[#E5E5E5] shadow-2xl animate-rfh-fade-up overflow-hidden">
        {/* Top Header */}
        <div className="px-6 py-5 border-b border-[#EFEFEF] flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.2em] uppercase text-[#737373]">
              BELVARAW RAW FASHION HUB
            </p>
            <h2 className="font-display text-base font-semibold tracking-[0.12em] uppercase text-[#111111] mt-0.5">
              {user
                ? 'Your Account'
                : mode === 'signup'
                ? 'Create Account'
                : mode === 'reset'
                ? 'Reset Password'
                : 'Account Sign In'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="w-9 h-9 inline-flex items-center justify-center text-[#111111] hover:bg-[#F5F5F5] cursor-pointer"
          >
            <X className="w-5 h-5 stroke-[1.5]" />
          </button>
        </div>

        <div className="p-6 max-h-[82vh] overflow-y-auto overscroll-contain">
          {user ? (
            /* Signed-In Account Overview */
            <div className="space-y-5">
              <div className="p-4 border border-[#EAEAEA] bg-[#FAFAFA] space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111111] truncate">
                      {user.displayName || 'Belvaraw Raw Fashion Hub Member'}
                    </p>
                    <p className="text-xs font-mono text-[#525252] truncate mt-0.5">
                      {user.email}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 text-[10px] font-medium tracking-[0.14em] uppercase border ${
                      isAdminCloudSynced
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : user.emailVerified
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {isAdminCloudSynced
                      ? 'Verified Admin'
                      : user.emailVerified
                      ? 'Verified'
                      : 'Unverified'}
                  </span>
                </div>
              </div>

              {!user.emailVerified && (
                <div className="p-4 border border-amber-200 bg-amber-50/70 space-y-3">
                  <div className="flex items-start gap-2.5 text-xs text-amber-950">
                    <Mail className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                    <p className="leading-relaxed">
                      {isAdminEmail
                        ? 'Verify your admin email address from your inbox to unlock full Admin Dashboard cloud sync.'
                        : 'Verify your email address from your inbox to link your orders to your cloud account.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleResendVerification}
                      className="h-9 px-3 border border-amber-400 bg-white text-[11px] font-medium tracking-[0.1em] uppercase text-amber-950 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                    >
                      Resend Email
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleRefreshVerification}
                      className="inline-flex items-center gap-1.5 h-9 px-3 bg-[#111111] text-white text-[11px] font-medium tracking-[0.1em] uppercase hover:bg-[#2A2A2A] cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      Refresh Status
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="p-3 border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="space-y-2.5 pt-1">
                {onOpenAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAccount();
                    }}
                    data-testid="auth-modal-open-account"
                    className="w-full h-11 px-4 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <UserIcon className="w-4 h-4" aria-hidden="true" />
                    <span>My Account &amp; Orders</span>
                  </button>
                )}

                {isAdminCloudSynced && onOpenAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin();
                    }}
                    className="w-full h-11 px-4 border border-[#111111] bg-white text-[#111111] text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#111111] hover:text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Open Admin Dashboard</span>
                  </button>
                )}

                {onOpenTrackOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTrackOrder();
                    }}
                    className="w-full h-10 px-4 border border-[#D4D4D4] text-xs font-medium tracking-[0.14em] uppercase text-[#111111] hover:border-[#111111] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <PackageSearch className="w-4 h-4" aria-hidden="true" />
                    <span>Track Your Order</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    await signOutAdmin();
                    onClose();
                  }}
                  className="w-full h-10 px-4 border border-[#EAEAEA] text-xs font-medium tracking-[0.14em] uppercase text-[#525252] hover:border-[#111111] hover:text-[#111111] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            /* Signed-Out Forms (Sign In / Create Account / Reset Password) */
            <div className="space-y-5">
              {mode !== 'reset' && (
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="grid grid-cols-2 border border-[#E5E5E5] p-1 bg-[#FAFAFA]"
                >
                  <button
                    type="button"
                    role="tab"
                    data-testid="auth-tab-signin"
                    aria-selected={mode === 'signin'}
                    onClick={() => switchMode('signin')}
                    className={`h-9 text-[11px] font-medium tracking-[0.16em] uppercase transition-colors cursor-pointer ${
                      mode === 'signin'
                        ? 'bg-[#111111] text-white'
                        : 'text-[#525252] hover:text-[#111111]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-testid="auth-tab-signup"
                    aria-selected={mode === 'signup'}
                    onClick={() => switchMode('signup')}
                    className={`h-9 text-[11px] font-medium tracking-[0.16em] uppercase transition-colors cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-[#111111] text-white'
                        : 'text-[#525252] hover:text-[#111111]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {showMethodToggle && (
                <div
                  role="group"
                  aria-label="Email authentication method"
                  className="grid grid-cols-2 gap-2"
                >
                  <button
                    type="button"
                    data-testid="auth-method-password-btn"
                    aria-pressed={activeEmailMethod === 'password'}
                    onClick={() => switchEmailMethod('password')}
                    className={`h-9 px-3 border text-[11px] font-medium tracking-[0.12em] uppercase inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      activeEmailMethod === 'password'
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#D4D4D4] bg-white text-[#525252] hover:border-[#111111] hover:text-[#111111]'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Password</span>
                  </button>
                  <button
                    type="button"
                    data-testid="auth-method-code-btn"
                    aria-pressed={activeEmailMethod === 'code'}
                    onClick={() => switchEmailMethod('code')}
                    className={`h-9 px-3 border text-[11px] font-medium tracking-[0.12em] uppercase inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      activeEmailMethod === 'code'
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#D4D4D4] bg-white text-[#525252] hover:border-[#111111] hover:text-[#111111]'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Email Code</span>
                  </button>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 border border-red-200 bg-red-50 text-xs text-red-800 flex items-start gap-2 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div
                  role="status"
                  className="p-3 border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-start gap-2 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {/* Email & Password Sign In */}
              {mode === 'signin' && activeEmailMethod === 'password' && (
                <form onSubmit={handleSignInSubmit} noValidate className="space-y-4">
                  <div>
                    <label
                      htmlFor="auth-signin-email"
                      className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-signin-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="auth-signin-password"
                        className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252]"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-[11px] text-[#525252] underline underline-offset-4 hover:text-[#111111] cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="auth-signin-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full h-11 pl-3.5 pr-10 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#737373] hover:text-[#111111] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Signing In...' : 'Sign In with Email'}
                  </button>
                </form>
              )}

              {/* Email & Password Create Account */}
              {mode === 'signup' && activeEmailMethod === 'password' && (
                <form onSubmit={handleSignUpSubmit} noValidate className="space-y-4">
                  <div>
                    <label
                      htmlFor="auth-signup-name"
                      className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="auth-signup-name"
                      type="text"
                      autoComplete="name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-signup-email"
                      className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-signup-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-signup-password"
                      className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                    >
                      Password (min. 6 characters)
                    </label>
                    <div className="relative">
                      <input
                        id="auth-signup-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Create a password"
                        className="w-full h-11 pl-3.5 pr-10 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#737373] hover:text-[#111111] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-signup-confirm"
                      className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="auth-signup-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Creating Account...' : 'Create Account'}
                  </button>
                </form>
              )}

              {/* 6-Digit Email Verification Code Flow (Both Sign In & Create Account) */}
              {mode !== 'reset' && activeEmailMethod === 'code' && (
                !codeSent ? (
                  <form onSubmit={handleRequestCodeSubmit} noValidate className="space-y-4">
                    <p className="text-xs text-[#525252] leading-relaxed">
                      {mode === 'signup'
                        ? 'Enter your name and email address to receive a one-time 6-digit verification code and create your account without a password.'
                        : 'Enter your email address and we will send a one-time 6-digit verification code to sign you in.'}
                    </p>

                    {mode === 'signup' && (
                      <div>
                        <label
                          htmlFor="auth-code-name"
                          className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                        >
                          Full Name
                        </label>
                        <input
                          id="auth-code-name"
                          data-testid="auth-code-name-input"
                          type="text"
                          autoComplete="name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Your full name"
                          className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-code-email"
                        className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                      >
                        Email Address
                      </label>
                      <input
                        id="auth-code-email"
                        data-testid="auth-code-email-input"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                      />
                    </div>

                    <button
                      type="submit"
                      data-testid="auth-code-request-btn"
                      disabled={submitting}
                      className="w-full h-11 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {submitting
                          ? 'Sending Code...'
                          : mode === 'signup'
                          ? 'Send Sign-Up Code'
                          : 'Send Sign-In Code'}
                      </span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyCodeSubmit} noValidate className="space-y-4">
                    <div className="p-3.5 border border-[#E5E5E5] bg-[#FAFAFA] space-y-1">
                      <p className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#737373]">
                        Code Sent To
                      </p>
                      <p className="text-sm font-mono text-[#111111] truncate">{email.trim()}</p>
                    </div>

                    {previewCode && (
                      <div className="p-3.5 border border-[#111111] bg-[#FAFAFA] flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-semibold tracking-[0.16em] uppercase text-[#525252]">
                            Preview Verification Code
                          </p>
                          <p
                            data-testid="auth-code-preview-value"
                            className="text-lg font-mono font-bold tracking-[0.28em] text-[#111111] mt-0.5"
                          >
                            {previewCode}
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="auth-code-autofill-btn"
                          onClick={() => setVerificationCode(previewCode)}
                          className="h-9 px-3 border border-[#111111] bg-white text-[11px] font-medium tracking-[0.12em] uppercase text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer shrink-0"
                        >
                          Use Code
                        </button>
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-code-input"
                        className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                      >
                        6-Digit Verification Code
                      </label>
                      <input
                        id="auth-code-input"
                        data-testid="auth-code-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        value={verificationCode}
                        onChange={(e) =>
                          setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="000000"
                        className="w-full h-12 px-4 border border-[#D4D4D4] text-center font-mono text-lg tracking-[0.35em] text-[#111111] placeholder:text-[#D4D4D4] focus:outline-none focus:border-[#111111]"
                      />
                    </div>

                    <button
                      type="submit"
                      data-testid="auth-code-verify-btn"
                      disabled={submitting}
                      className="w-full h-11 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {submitting
                        ? 'Verifying...'
                        : mode === 'signup'
                        ? 'Verify & Create Account'
                        : 'Verify & Sign In'}
                    </button>

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleRequestCodeSubmit}
                        className="text-[11px] font-medium tracking-[0.1em] uppercase text-[#525252] underline underline-offset-4 hover:text-[#111111] cursor-pointer disabled:opacity-50"
                      >
                        Resend Code
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          resetCodeFlow();
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className="text-[11px] font-medium tracking-[0.1em] uppercase text-[#525252] underline underline-offset-4 hover:text-[#111111] cursor-pointer disabled:opacity-50"
                      >
                        Change Email
                      </button>
                    </div>
                  </form>
                )
              )}

              {/* Notice when both email methods are disabled (Google-only mode) */}
              {mode !== 'reset' && activeEmailMethod === 'none' && (
                <div
                  data-testid="auth-email-disabled-notice"
                  className="p-4 border border-[#E5E5E5] bg-[#FAFAFA] text-xs text-[#525252] leading-relaxed"
                >
                  {mode === 'signup'
                    ? 'Email account registration is currently disabled by the store administrator. Create your account using Google below.'
                    : 'Email sign-in is currently disabled by the store administrator. Sign in using Google below.'}
                </div>
              )}

              {mode === 'reset' && authMethods.emailPasswordEnabled && (
                <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
                  <p className="text-xs text-[#525252] leading-relaxed">
                    Enter your account email and we will send a link to reset your password.
                  </p>
                  <div>
                    <label
                      htmlFor="auth-reset-email"
                      className="block text-[11px] font-medium tracking-[0.14em] uppercase text-[#525252] mb-1.5"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-reset-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full h-11 px-3.5 border border-[#D4D4D4] text-sm text-[#111111] placeholder:text-[#A3A3A3] focus:outline-none focus:border-[#111111]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full h-11 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-[#2A2A2A] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? 'Sending...' : 'Send Reset Link'}
                  </button>

                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="w-full h-10 border border-[#D4D4D4] text-xs font-medium tracking-[0.14em] uppercase text-[#111111] hover:border-[#111111] cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </form>
              )}

              {mode !== 'reset' && (
                <>
                  {authMethods.googleEnabled && (
                    <>
                      {activeEmailMethod !== 'none' && (
                        <div className="relative flex items-center justify-center py-1">
                          <div className="w-full border-t border-[#EAEAEA]" />
                          <span className="bg-white px-3 text-[10px] tracking-[0.2em] uppercase text-[#8A8A8A]">
                            Or
                          </span>
                          <div className="w-full border-t border-[#EAEAEA]" />
                        </div>
                      )}

                      <button
                        type="button"
                        data-testid="auth-google-btn"
                        disabled={submitting}
                        onClick={handleGoogleSignIn}
                        className="w-full h-11 px-4 border border-[#111111] bg-white text-xs font-medium tracking-[0.14em] uppercase text-[#111111] hover:bg-[#111111] hover:text-white transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60"
                      >
                        <UserIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Continue with Google</span>
                      </button>
                    </>
                  )}

                  {onOpenAccount && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAccount();
                      }}
                      className="w-full h-10 px-4 border border-[#E5E5E5] bg-[#FAFAFA] text-[11px] font-medium tracking-[0.12em] uppercase text-[#3F3F46] hover:border-[#111111] hover:text-[#111111] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <PackageSearch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>View Orders &amp; Saved Addresses</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
