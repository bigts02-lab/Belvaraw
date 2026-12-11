import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_HERO_POSTER_URL,
  DEFAULT_HERO_VIDEO_CONFIG,
  DEFAULT_HERO_VIDEO_URL,
  normalizeHeroVideoConfig,
  resolveHeroVideoSource,
  validateHeroVideoUrl,
} from './heroMedia.ts';

test('defaults cleanly to built-in Belvaraw runway campaign video when empty', () => {
  const resolved = resolveHeroVideoSource('');
  assert.equal(resolved.kind, 'native');
  assert.equal(resolved.src, DEFAULT_HERO_VIDEO_URL);
  assert.equal(resolved.isDefault, true);
});

test('resolves YouTube watch, short, and share URLs into muted autoplay looping embeds', () => {
  const urls = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?t=12',
    'https://youtube.com/shorts/dQw4w9WgXcQ',
    'youtube.com/embed/dQw4w9WgXcQ',
  ];

  for (const url of urls) {
    const resolved = resolveHeroVideoSource(url);
    assert.equal(resolved.kind, 'youtube', `Expected youtube for ${url}`);
    assert.equal(resolved.isDefault, false);
    assert.ok(resolved.embedUrl?.startsWith('https://www.youtube.com/embed/dQw4w9WgXcQ?'));
    assert.ok(resolved.embedUrl?.includes('autoplay=1'));
    assert.ok(resolved.embedUrl?.includes('mute=1'));
    assert.ok(resolved.embedUrl?.includes('loop=1'));
    assert.ok(resolved.embedUrl?.includes('playlist=dQw4w9WgXcQ'));
    assert.ok(resolved.embedUrl?.includes('controls=0'));
  }
});

test('resolves Vimeo URLs into background autoplay looping embeds', () => {
  const resolved = resolveHeroVideoSource('https://vimeo.com/76979871');
  assert.equal(resolved.kind, 'vimeo');
  assert.equal(resolved.isDefault, false);
  assert.ok(resolved.embedUrl?.startsWith('https://player.vimeo.com/video/76979871?'));
  assert.ok(resolved.embedUrl?.includes('background=1'));
  assert.ok(resolved.embedUrl?.includes('muted=1'));
  assert.ok(resolved.embedUrl?.includes('loop=1'));
});

test('accepts direct HTTPS MP4/WebM links and uploaded /assets/ files as native video', () => {
  const mp4 = resolveHeroVideoSource('https://cdn.example.com/fashion/runway-2026.mp4');
  assert.equal(mp4.kind, 'native');
  assert.equal(mp4.src, 'https://cdn.example.com/fashion/runway-2026.mp4');
  assert.equal(mp4.isDefault, false);

  const uploaded = resolveHeroVideoSource('/assets/hero-custom-12345.mp4');
  assert.equal(uploaded.kind, 'native');
  assert.equal(uploaded.src, '/assets/hero-custom-12345.mp4');
  assert.equal(uploaded.isDefault, false);
});

test('rejects dangerous URL schemes and path traversal attempts', () => {
  for (const bad of [
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '/assets/../server.ts',
    '/etc/passwd',
    'not a url',
  ]) {
    const check = validateHeroVideoUrl(bad);
    assert.equal(check.ok, false, `Expected failure for ${bad}`);
    const resolved = resolveHeroVideoSource(bad);
    assert.equal(resolved.src, DEFAULT_HERO_VIDEO_URL);
    assert.equal(resolved.isDefault, true);
  }
});

test('normalizeHeroVideoConfig preserves valid copy and falls back safely for blank fields', () => {
  const normalized = normalizeHeroVideoConfig({
    videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
    eyebrow: 'AUTUMN COUTURE FILM',
    headline: 'Tailored For Movement.',
    subtitle: 'Hand-finished wool and raw leather essentials.',
  });
  assert.equal(normalized.videoUrl, 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(normalized.posterUrl, DEFAULT_HERO_POSTER_URL);
  assert.equal(normalized.eyebrow, 'AUTUMN COUTURE FILM');
  assert.equal(normalized.headline, 'Tailored For Movement.');
  assert.equal(normalized.subtitle, 'Hand-finished wool and raw leather essentials.');

  const blank = normalizeHeroVideoConfig({});
  assert.equal(blank.videoUrl, DEFAULT_HERO_VIDEO_CONFIG.videoUrl);
  assert.equal(blank.headline, DEFAULT_HERO_VIDEO_CONFIG.headline);
});
