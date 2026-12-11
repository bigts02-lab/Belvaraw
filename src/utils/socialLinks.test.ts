import test from 'node:test';
import assert from 'node:assert/strict';
import type { StoreContactInfo } from '../types';
import {
  createEmptySocialLinks,
  getVisibleSocialLinks,
  normalizeSocialLinks,
  sanitizeSocialUrl,
} from './socialLinks';

const BASE_CONTACT: StoreContactInfo = {
  email: 'rawmarket360@gmail.com',
  phone: '+234 809 555 0194',
  whatsapp: '+234 809 555 0194',
  studioAddress: '14 Admiralty Way, Lekki Phase 1',
  cityCountry: 'Lagos, Nigeria',
  businessHours: 'Mon - Sat',
  shippingOrigin: 'Lagos, Nigeria',
  instagramHandle: '@belvaraw',
  twitterHandle: '@belvaraw',
  tiktokHandle: '@belvaraw',
};

test('sanitizeSocialUrl normalizes handles, bare domains, and WhatsApp phone numbers safely', () => {
  assert.equal(
    sanitizeSocialUrl('instagram', '@belvaraw'),
    'https://instagram.com/belvaraw'
  );
  assert.equal(
    sanitizeSocialUrl('tiktok', '@belvaraw'),
    'https://tiktok.com/@belvaraw'
  );
  assert.equal(
    sanitizeSocialUrl('twitter', 'x.com/belvaraw'),
    'https://x.com/belvaraw'
  );
  assert.equal(
    sanitizeSocialUrl('whatsapp', '+234 809 555 0194'),
    'https://wa.me/2348095550194'
  );
  assert.equal(
    sanitizeSocialUrl('facebook', 'https://facebook.com/belvarawhub'),
    'https://facebook.com/belvarawhub'
  );
  assert.equal(sanitizeSocialUrl('instagram', 'javascript:alert(1)'), '');
  assert.equal(sanitizeSocialUrl('youtube', 'data:text/html,boom'), '');
  assert.equal(sanitizeSocialUrl('instagram', '   '), '');
});

test('getVisibleSocialLinks hides platforms when neither link nor toggle is active', () => {
  const none = getVisibleSocialLinks({
    ...BASE_CONTACT,
    socialLinks: createEmptySocialLinks(),
  });
  assert.equal(none.length, 0);

  const missingField = getVisibleSocialLinks(BASE_CONTACT);
  assert.equal(missingField.length, 0);
});

test('getVisibleSocialLinks shows button when link is provided OR toggle is enabled', () => {
  const visible = getVisibleSocialLinks({
    ...BASE_CONTACT,
    socialLinks: {
      // Link provided even if toggle is false -> appears
      instagram: { enabled: false, url: 'https://instagram.com/belvaraw_official' },
      // Toggle enabled even without custom link -> appears using fallback handle/root
      tiktok: { enabled: true, url: '' },
      // Toggle enabled on platform without legacy handle -> appears with platform defaultUrl
      youtube: { enabled: true, url: '' },
      // Neither enabled nor link -> stays hidden
      facebook: { enabled: false, url: '' },
    },
  });

  assert.deepEqual(
    visible.map((v) => v.id),
    ['instagram', 'tiktok', 'youtube']
  );
  assert.equal(visible[0].href, 'https://instagram.com/belvaraw_official');
  assert.equal(visible[1].href, 'https://tiktok.com/@belvaraw');
  assert.equal(visible[2].href, 'https://youtube.com');
});

test('normalizeSocialLinks preserves valid entries and fills missing platforms', () => {
  const normalized = normalizeSocialLinks({
    instagram: { enabled: true, url: '  https://instagram.com/belvaraw  ' },
  });
  assert.equal(normalized.instagram.enabled, true);
  assert.equal(normalized.instagram.url, 'https://instagram.com/belvaraw');
  assert.equal(normalized.pinterest.enabled, false);
  assert.equal(normalized.pinterest.url, '');
});
