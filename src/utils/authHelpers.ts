import type { AuthMethodKey, AuthMethodsConfig } from '../types';

export interface AuthValidationResult {
  valid: boolean;
  error?: string;
}

export const DEFAULT_AUTH_METHODS: AuthMethodsConfig = {
  emailPasswordEnabled: true,
  emailCodeEnabled: true,
  googleEnabled: true,
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SIX_DIGIT_CODE_PATTERN = /^\d{6}$/;

export function isValidEmailAddress(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export function normalizeAuthMethodsConfig(
  incoming?: Partial<AuthMethodsConfig> | null
): AuthMethodsConfig {
  const emailPasswordEnabled =
    typeof incoming?.emailPasswordEnabled === 'boolean'
      ? incoming.emailPasswordEnabled
      : DEFAULT_AUTH_METHODS.emailPasswordEnabled;
  const emailCodeEnabled =
    typeof incoming?.emailCodeEnabled === 'boolean'
      ? incoming.emailCodeEnabled
      : DEFAULT_AUTH_METHODS.emailCodeEnabled;
  const googleEnabled =
    typeof incoming?.googleEnabled === 'boolean'
      ? incoming.googleEnabled
      : DEFAULT_AUTH_METHODS.googleEnabled;

  // Guardrail: never allow all methods to be off simultaneously due to stale/corrupt storage
  if (!emailPasswordEnabled && !emailCodeEnabled && !googleEnabled) {
    return {
      emailPasswordEnabled: false,
      emailCodeEnabled: true,
      googleEnabled: false,
    };
  }

  return {
    emailPasswordEnabled,
    emailCodeEnabled,
    googleEnabled,
  };
}

export function countEnabledAuthMethods(config: AuthMethodsConfig): number {
  return (
    (config.emailPasswordEnabled ? 1 : 0) +
    (config.emailCodeEnabled ? 1 : 0) +
    (config.googleEnabled ? 1 : 0)
  );
}

export function toggleAuthMethodConfig(
  current: AuthMethodsConfig,
  method: AuthMethodKey,
  enabled: boolean
): { ok: boolean; next: AuthMethodsConfig; error?: string } {
  const normalized = normalizeAuthMethodsConfig(current);
  const next: AuthMethodsConfig = {
    ...normalized,
    ...(method === 'email_password' ? { emailPasswordEnabled: enabled } : {}),
    ...(method === 'email_code' ? { emailCodeEnabled: enabled } : {}),
    ...(method === 'google' ? { googleEnabled: enabled } : {}),
  };

  if (countEnabledAuthMethods(next) === 0) {
    return {
      ok: false,
      next: normalized,
      error:
        'At least one sign-in/sign-up method must remain enabled so customers can access their accounts.',
    };
  }

  return { ok: true, next };
}

export function resolveActiveEmailAuthMethod(
  config: AuthMethodsConfig,
  preferred: 'password' | 'code'
): 'password' | 'code' | 'none' {
  const normalized = normalizeAuthMethodsConfig(config);
  if (preferred === 'password' && normalized.emailPasswordEnabled) return 'password';
  if (preferred === 'code' && normalized.emailCodeEnabled) return 'code';
  if (normalized.emailPasswordEnabled) return 'password';
  if (normalized.emailCodeEnabled) return 'code';
  return 'none';
}

export function validateSignInInput(email: string, password: string): AuthValidationResult {
  const trimmedEmail = email.trim();
  if (!trimmedEmail) {
    return { valid: false, error: 'Please enter your email address.' };
  }
  if (!isValidEmailAddress(trimmedEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (!password) {
    return { valid: false, error: 'Please enter your password.' };
  }
  if (password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters long.' };
  }
  return { valid: true };
}

export function validateSignUpInput(input: {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): AuthValidationResult {
  const trimmedName = input.displayName.trim();
  const trimmedEmail = input.email.trim();

  if (trimmedName.length < 2) {
    return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
  }
  if (trimmedName.length > 80) {
    return { valid: false, error: 'Name must be 80 characters or fewer.' };
  }
  if (!trimmedEmail || !isValidEmailAddress(trimmedEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (input.password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters long.' };
  }
  if (input.password !== input.confirmPassword) {
    return { valid: false, error: 'Passwords do not match. Please re-enter your password.' };
  }
  return { valid: true };
}

export function validateAuthCodeRequestInput(input: {
  mode: 'signin' | 'signup';
  email: string;
  displayName?: string;
}): AuthValidationResult {
  const trimmedEmail = input.email.trim();
  if (input.mode === 'signup') {
    const trimmedName = (input.displayName || '').trim();
    if (trimmedName.length < 2) {
      return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
    }
    if (trimmedName.length > 80) {
      return { valid: false, error: 'Name must be 80 characters or fewer.' };
    }
  }
  if (!trimmedEmail || !isValidEmailAddress(trimmedEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  return { valid: true };
}

export function validateAuthCodeVerifyInput(input: {
  mode: 'signin' | 'signup';
  email: string;
  code: string;
  displayName?: string;
}): AuthValidationResult {
  const baseCheck = validateAuthCodeRequestInput({
    mode: input.mode,
    email: input.email,
    displayName: input.displayName,
  });
  if (!baseCheck.valid) return baseCheck;

  const digits = input.code.replace(/\s+/g, '');
  if (!SIX_DIGIT_CODE_PATTERN.test(digits)) {
    return { valid: false, error: 'Please enter the 6-digit verification code.' };
  }
  return { valid: true };
}

export function extractFirebaseAuthErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code?: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  if (error instanceof Error) {
    const match = error.message.match(/auth\/[a-z0-9-]+/i);
    if (match) return match[0].toLowerCase();
  }
  return '';
}

export function formatFirebaseAuthError(error: unknown): string {
  const code = extractFirebaseAuthErrorCode(error);

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Use Sign In with Code or Continue with Google instead.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact Belvaraw Raw Fashion Hub support.';
    case 'auth/too-many-requests':
      return 'Too many unsuccessful attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching authentication server. Check your connection and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google Sign-In window was closed before completing.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups or use Email Verification Code.';
    default:
      return 'Unable to complete authentication right now. Please check your details and try again.';
  }
}
