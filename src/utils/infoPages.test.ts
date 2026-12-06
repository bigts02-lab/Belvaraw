import test from 'node:test';
import assert from 'node:assert/strict';
import { getInfoPagePath, INFO_PAGES, resolveInfoPageFromPath } from './infoPages';

test('every InfoPageSlug maps cleanly to a unique URL path and resolves back', () => {
  const paths = new Set<string>();
  for (const page of INFO_PAGES) {
    const path = getInfoPagePath(page.slug);
    assert.equal(path, page.path);
    assert.ok(!paths.has(path), `Duplicate path detected: ${path}`);
    paths.add(path);
    assert.equal(resolveInfoPageFromPath(path), page.slug);
    assert.equal(resolveInfoPageFromPath(`${path}/`), page.slug);
  }
});

test('resolveInfoPageFromPath returns null for non-info storefront paths', () => {
  assert.equal(resolveInfoPageFromPath('/'), null);
  assert.equal(resolveInfoPageFromPath('/store'), null);
  assert.equal(resolveInfoPageFromPath('/catalog'), null);
  assert.equal(resolveInfoPageFromPath('/admin'), null);
  assert.equal(resolveInfoPageFromPath('/product/rfh-croc-leather-top'), null);
});
