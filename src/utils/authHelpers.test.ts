import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AUTH_METHODS,
  countEnabledAuthMethods,
  formatFirebaseAuthError,
  normalizeAuthMethodsConfig,
  resolveActiveEmailAuthMethod,
  toggleAuthMethodConfig,
  validateAuthCodeRequestInput,
  validateAuthCodeVerifyInput,
  validateSignInInput,
  validateSignUpInput,
} from './authHelpers';

test('validateSignInInput rejects missing or malformed inputs and accepts valid credentials', () => {
  assert.equal(validateSignInInput('', 'secret123').valid, false);
  assert.equal(validateSignInInput('not-an-email', 'secret123').valid, false);
  assert.equal(validateSignInInput('client@rawfashionhub.com', '123').valid, false);
  assert.equal(validateSignInInput('client@rawfashionhub.com', 'secret123').valid, true);
});

test('validateSignUpInput checks name, email, password length, and confirmation match', () => {
  assert.equal(
    validateSignUpInput({
      displayName: 'A',
      email: 'client@rawfashionhub.com',
      password: 'password1',
      confirmPassword: 'password1',
    }).valid,
    false
  );

  assert.equal(
    validateSignUpInput({
      displayName: 'Tunde Adeyemi',
      email: 'client@rawfashionhub.com',
      password: 'password1',
      confirmPassword: 'password2',
    }).valid,
    false
  );

  assert.equal(
    validateSignUpInput({
      displayName: 'Tunde Adeyemi',
      email: 'client@rawfashionhub.com',
      password: 'password1',
      confirmPassword: 'password1',
    }).valid,
    true
  );
});

test('normalizeAuthMethodsConfig provides safe defaults and prevents zero-enabled lockout', () => {
  assert.deepEqual(normalizeAuthMethodsConfig(undefined), DEFAULT_AUTH_METHODS);
  assert.deepEqual(normalizeAuthMethodsConfig({ emailPasswordEnabled: false }), {
    emailPasswordEnabled: false,
    emailCodeEnabled: true,
    googleEnabled: true,
  });

  // All-false corrupted config falls back to emailCodeEnabled: true
  const fallback = normalizeAuthMethodsConfig({
    emailPasswordEnabled: false,
    emailCodeEnabled: false,
    googleEnabled: false,
  });
  assert.equal(countEnabledAuthMethods(fallback), 1);
  assert.equal(fallback.emailCodeEnabled, true);
});

test('toggleAuthMethodConfig disables/enables methods and blocks disabling the last remaining method', () => {
  const step1 = toggleAuthMethodConfig(DEFAULT_AUTH_METHODS, 'email_password', false);
  assert.equal(step1.ok, true);
  assert.equal(step1.next.emailPasswordEnabled, false);

  const step2 = toggleAuthMethodConfig(step1.next, 'google', false);
  assert.equal(step2.ok, true);
  assert.equal(step2.next.googleEnabled, false);
  assert.equal(countEnabledAuthMethods(step2.next), 1);

  // Attempting to disable the last remaining method must fail
  const blocked = toggleAuthMethodConfig(step2.next, 'email_code', false);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.next.emailCodeEnabled, true);
  assert.match(blocked.error || '', /At least one/i);
});

test('resolveActiveEmailAuthMethod falls back cleanly when password or code is disabled', () => {
  assert.equal(
    resolveActiveEmailAuthMethod(
      { emailPasswordEnabled: false, emailCodeEnabled: true, googleEnabled: true },
      'password'
    ),
    'code'
  );
  assert.equal(
    resolveActiveEmailAuthMethod(
      { emailPasswordEnabled: true, emailCodeEnabled: false, googleEnabled: true },
      'code'
    ),
    'password'
  );
  assert.equal(
    resolveActiveEmailAuthMethod(
      { emailPasswordEnabled: false, emailCodeEnabled: false, googleEnabled: true },
      'code'
    ),
    'none'
  );
});

test('validateAuthCodeRequestInput & validateAuthCodeVerifyInput enforce name on signup and strict 6-digit codes', () => {
  assert.equal(
    validateAuthCodeRequestInput({ mode: 'signup', email: 'ada@example.com', displayName: 'A' }).valid,
    false
  );
  assert.equal(
    validateAuthCodeRequestInput({ mode: 'signup', email: 'ada@example.com', displayName: 'Ada Obi' }).valid,
    true
  );
  assert.equal(
    validateAuthCodeRequestInput({ mode: 'signin', email: 'ada@example.com' }).valid,
    true
  );
  assert.equal(
    validateAuthCodeVerifyInput({ mode: 'signin', email: 'ada@example.com', code: '12345' }).valid,
    false
  );
  assert.equal(
    validateAuthCodeVerifyInput({ mode: 'signin', email: 'ada@example.com', code: '12ab56' }).valid,
    false
  );
  assert.equal(
    validateAuthCodeVerifyInput({ mode: 'signin', email: 'ada@example.com', code: '482910' }).valid,
    true
  );
});

test('formatFirebaseAuthError maps common Firebase Auth codes to clear messages', () => {
  assert.match(
    formatFirebaseAuthError({ code: 'auth/operation-not-allowed' }),
    /Sign In with Code/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/email-already-in-use' }),
    /already exists/i
  );
  assert.match(
    formatFirebaseAuthError({ code: 'auth/invalid-credential' }),
    /Incorrect email or password/i
  );
  assert.match(
    formatFirebaseAuthError(new Error('Firebase: Error (auth/weak-password).')),
    /at least 6 characters/i
  );
});
