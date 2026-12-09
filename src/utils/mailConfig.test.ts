import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WEBSITE_NOREPLY_CONFIG,
  RESEND_SANDBOX_NOREPLY_EMAIL,
  appendNoReplyNoticeHtml,
  appendNoReplyNoticeText,
  buildFormattedFromHeader,
  getEffectiveNoReplyEmail,
  isResendDomainVerificationError,
  normalizeWebsiteNoReplyConfig,
  parseFromHeaderToNoReplyConfig,
  resolveLiveWebsiteUrl,
  sanitizeFromDisplayName,
  sanitizeWebsiteUrl,
  suggestNoReplyForDomain,
  validateNoReplyEmailAddress,
  validateResendApiKeyFormat,
} from './mailConfig.ts';

test('validateResendApiKeyFormat accepts real re_ keys and rejects placeholders or invalid formats', () => {
  const valid = validateResendApiKeyFormat('re_AbCdEfGh1234567890_xyz');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 're_AbCdEfGh1234567890_xyz');

  assert.equal(validateResendApiKeyFormat('').valid, false);
  assert.equal(validateResendApiKeyFormat('sk_live_1234567890123456').valid, false);
  assert.equal(validateResendApiKeyFormat('re_test_1234567890').valid, false);
  assert.equal(validateResendApiKeyFormat('re_demo_abcdefghij').valid, false);
  assert.equal(validateResendApiKeyFormat('re_short').valid, false);
  assert.equal(validateResendApiKeyFormat('re_has space inside key').valid, false);
});

test('validateNoReplyEmailAddress enforces valid format and blocks CRLF header injection', () => {
  const ok = validateNoReplyEmailAddress('  NoReply@Belvaraw.com  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'noreply@belvaraw.com');

  assert.equal(validateNoReplyEmailAddress('noreply@belvaraw.com\r\nBcc: evil@attacker.com').valid, false);
  assert.equal(validateNoReplyEmailAddress('Belvaraw <noreply@belvaraw.com>').valid, false);
  assert.equal(validateNoReplyEmailAddress('not-an-email').valid, false);
});

test('buildFormattedFromHeader formats custom no-reply and Resend sandbox senders cleanly', () => {
  const customHeader = buildFormattedFromHeader({
    ...DEFAULT_WEBSITE_NOREPLY_CONFIG,
    mode: 'custom_noreply',
    fromName: 'Belvaraw Raw Fashion Hub',
    noReplyEmail: 'noreply@belvaraw.com',
  });
  assert.equal(customHeader, 'Belvaraw Raw Fashion Hub <noreply@belvaraw.com>');

  const sandboxHeader = buildFormattedFromHeader({
    ...DEFAULT_WEBSITE_NOREPLY_CONFIG,
    mode: 'resend_sandbox',
    fromName: 'Belvaraw <Injected>\r\n',
    noReplyEmail: 'noreply@belvaraw.com',
  });
  assert.equal(sandboxHeader, `Belvaraw Injected <${RESEND_SANDBOX_NOREPLY_EMAIL}>`);
  assert.equal(
    getEffectiveNoReplyEmail({ ...DEFAULT_WEBSITE_NOREPLY_CONFIG, mode: 'resend_sandbox' }),
    RESEND_SANDBOX_NOREPLY_EMAIL
  );
});

test('parseFromHeaderToNoReplyConfig detects sandbox vs custom no-reply env headers', () => {
  const sandboxParsed = parseFromHeaderToNoReplyConfig('Belvaraw Raw Fashion Hub <onboarding@resend.dev>');
  assert.equal(sandboxParsed.mode, 'resend_sandbox');
  assert.equal(sandboxParsed.fromName, 'Belvaraw Raw Fashion Hub');

  const customParsed = parseFromHeaderToNoReplyConfig('Belvaraw Studio <no-reply@belvaraw.com>');
  assert.equal(customParsed.mode, 'custom_noreply');
  assert.equal(customParsed.fromName, 'Belvaraw Studio');
  assert.equal(customParsed.noReplyEmail, 'no-reply@belvaraw.com');
});

test('normalizeWebsiteNoReplyConfig falls back safely on malformed input', () => {
  const normalized = normalizeWebsiteNoReplyConfig({
    mode: 'invalid_mode',
    fromName: '   ',
    noReplyEmail: 'bad-email',
    replyToEmail: 'support@belvaraw.com',
    strictNoReply: false,
  });
  assert.equal(normalized.mode, 'custom_noreply');
  assert.equal(normalized.fromName, 'Belvaraw Raw Fashion Hub');
  assert.equal(normalized.noReplyEmail, 'noreply@belvaraw.com');
  assert.equal(normalized.replyToEmail, 'support@belvaraw.com');
  assert.equal(normalized.strictNoReply, false);
});

test('appendNoReplyNoticeText and appendNoReplyNoticeHtml add notice once when strictNoReply is enabled', () => {
  const textOnce = appendNoReplyNoticeText('Hello Belvaraw', DEFAULT_WEBSITE_NOREPLY_CONFIG);
  assert.match(textOnce, /automated no-reply message/i);
  assert.match(textOnce, /noreply@belvaraw\.com/);

  // Idempotent if called twice
  const textTwice = appendNoReplyNoticeText(textOnce, DEFAULT_WEBSITE_NOREPLY_CONFIG);
  assert.equal(textTwice, textOnce);

  // Skipped when strictNoReply is disabled
  const textSkipped = appendNoReplyNoticeText('Hello Belvaraw', {
    ...DEFAULT_WEBSITE_NOREPLY_CONFIG,
    strictNoReply: false,
  });
  assert.equal(textSkipped, 'Hello Belvaraw');

  const htmlOnce = appendNoReplyNoticeHtml('<html><body><p>Drop live</p></body></html>', DEFAULT_WEBSITE_NOREPLY_CONFIG);
  assert.match(htmlOnce, /automated no-reply message/i);
  assert.ok(htmlOnce.indexOf('automated no-reply message') < htmlOnce.indexOf('</body>'));
});

test('suggestNoReplyForDomain and isResendDomainVerificationError work accurately', () => {
  assert.equal(suggestNoReplyForDomain('https://www.belvaraw.com/shop'), 'noreply@belvaraw.com');
  assert.equal(suggestNoReplyForDomain('mail.belvaraw.co'), 'noreply@mail.belvaraw.co');
  assert.equal(suggestNoReplyForDomain('invalid'), 'noreply@belvaraw.com');

  assert.equal(isResendDomainVerificationError('The belvaraw.com domain is not verified.'), true);
  assert.equal(
    isResendDomainVerificationError('You can only send testing emails to your own email address.'),
    true
  );
  assert.equal(isResendDomainVerificationError('Invalid API key'), false);
  assert.equal(sanitizeFromDisplayName('  Belvaraw "Raw" <Hub>\n'), 'Belvaraw Raw Hub');
});

test('sanitizeWebsiteUrl and resolveLiveWebsiteUrl auto-detect live domain across AI Studio, Lovable, and custom domains', () => {
  assert.equal(sanitizeWebsiteUrl('belvaraw.com/'), 'https://belvaraw.com');
  assert.equal(sanitizeWebsiteUrl('https://my-store.lovable.app/path'), 'https://my-store.lovable.app');
  assert.equal(sanitizeWebsiteUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeWebsiteUrl('MY_APP_URL'), '');

  // Explicit Admin Website URL wins first
  assert.equal(
    resolveLiveWebsiteUrl({
      explicitWebsiteUrl: 'https://shop.belvaraw.com/',
      runtimeOrigin: 'https://my-store.lovable.app',
      envUrl: 'https://ais-dev.run.app',
    }),
    'https://shop.belvaraw.com'
  );

  // Runtime origin (e.g., Lovable domain) wins automatically when no explicit URL is set
  assert.equal(
    resolveLiveWebsiteUrl({
      explicitWebsiteUrl: '',
      runtimeOrigin: 'https://belvaraw-fashion.lovable.app',
      envUrl: 'https://ais-dev.run.app',
    }),
    'https://belvaraw-fashion.lovable.app'
  );

  // Env URL wins when runtimeOrigin is unavailable
  assert.equal(
    resolveLiveWebsiteUrl({
      runtimeOrigin: '',
      envUrl: 'https://custom-env.belvaraw.com/',
    }),
    'https://custom-env.belvaraw.com'
  );

  // Safe default fallback
  assert.equal(resolveLiveWebsiteUrl({}), 'https://belvaraw.com');
});

