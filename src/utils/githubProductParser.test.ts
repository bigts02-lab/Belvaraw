import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCandidatesFromImageTree,
  isValidGitHubFilePath,
  isValidGitHubSegment,
  parseProductsFromCsvText,
  parseProductsFromJsonText,
  sanitizeExternalImageUrl,
  selectCatalogFilesFromTree,
} from './githubProductParser';

const ctx = {
  owner: 'rawfashionhub',
  repo: 'catalog-2026',
  branch: 'main',
  filePath: 'data/products.json',
};

test('GitHub segment and file path validators block traversal and unsafe characters', () => {
  assert.equal(isValidGitHubSegment('rawfashionhub'), true);
  assert.equal(isValidGitHubSegment('my-repo.2026'), true);
  assert.equal(isValidGitHubSegment('../etc'), false);
  assert.equal(isValidGitHubSegment('owner/evil'), false);

  assert.equal(isValidGitHubFilePath('data/products.json'), true);
  assert.equal(isValidGitHubFilePath('../secret.env'), false);
  assert.equal(isValidGitHubFilePath('/etc/passwd'), false);
  assert.equal(isValidGitHubFilePath('data//products.json'), false);
});

test('sanitizeExternalImageUrl resolves relative GitHub paths and blocks unsafe or private URLs', () => {
  assert.equal(
    sanitizeExternalImageUrl('images/jacket.png', ctx),
    'https://raw.githubusercontent.com/rawfashionhub/catalog-2026/main/images/jacket.png'
  );
  assert.equal(
    sanitizeExternalImageUrl('https://images.unsplash.com/photo-123', ctx),
    'https://images.unsplash.com/photo-123'
  );
  assert.equal(sanitizeExternalImageUrl('javascript:alert(1)', ctx), null);
  assert.equal(sanitizeExternalImageUrl('data:text/html,<script>alert(1)</script>', ctx), null);
  assert.equal(sanitizeExternalImageUrl('https://127.0.0.1/secret.png', ctx), null);
  assert.equal(sanitizeExternalImageUrl('https://169.254.169.254/latest/meta-data', ctx), null);
});

test('parseProductsFromJsonText parses product arrays, resolves images, and flags duplicate SKUs', () => {
  const payload = JSON.stringify({
    products: [
      {
        name: 'Obsidian Leather Bomber',
        sku: 'RFH-OUT-001',
        category: 'jackets',
        price: '$420.00',
        image: './assets/bomber.jpg',
        colors: [{ name: 'Jet Black', hex: '#111111' }],
        sizeStock: { S: 3, M: 5, L: 5, XL: 2, '2XL': 1, '3XL': 1 },
      },
      {
        title: 'Studio Heavy Hoodie',
        price: 210,
        category: 'Tracksuits',
        images: ['https://cdn.example.com/hoodie.png', 'javascript:alert(1)'],
      },
    ],
  });

  const result = parseProductsFromJsonText(payload, ctx, [{ sku: 'RFH-OUT-001' }]);
  assert.equal(result.length, 2);
  assert.equal(result[0].name, 'OBSIDIAN LEATHER BOMBER');
  assert.equal(result[0].category, 'Outerwear');
  assert.equal(result[0].price, 420);
  assert.equal(result[0].duplicateSku, true);
  assert.equal(
    result[0].images[0],
    'https://raw.githubusercontent.com/rawfashionhub/catalog-2026/main/assets/bomber.jpg'
  );

  assert.equal(result[1].name, 'STUDIO HEAVY HOODIE');
  assert.equal(result[1].duplicateSku, false);
  assert.deepEqual(result[1].images, ['https://cdn.example.com/hoodie.png']);
});

test('parseProductsFromCsvText handles quoted descriptions and extracts valid products', () => {
  const csv = [
    'sku,name,category,price,description,image,color,stock',
    'GH-CAP-01,RFH Waxed Cap,Accessories,75,"Structured 6-panel, matte finish",assets/cap.png,Charcoal,18',
    'GH-TEE-02,RFH Boxy Tee,Tops,120,Heavyweight 320gsm cotton,https://cdn.example.com/tee.jpg,Bone,24',
  ].join('\n');

  const items = parseProductsFromCsvText(csv, { ...ctx, filePath: 'products.csv' }, []);
  assert.equal(items.length, 2);
  assert.equal(items[0].sku, 'GH-CAP-01');
  assert.equal(items[0].category, 'Accessories');
  assert.equal(items[0].description, 'Structured 6-panel, matte finish');
  assert.equal(items[0].sizeStock.M, 3);
  assert.equal(items[1].price, 120);
});

test('buildCandidatesFromImageTree converts product imagery folders into importable drafts', () => {
  const drafts = buildCandidatesFromImageTree(
    ['products/leather-trench-coat.jpg', 'public/favicon.png', 'products/women/ribbed-knit-skirt.webp'],
    { owner: 'rawfashionhub', repo: 'lookbook', branch: 'main' },
    []
  );

  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].name, 'RFH LEATHER TRENCH COAT');
  assert.equal(drafts[0].category, 'Outerwear');
  assert.equal(
    drafts[0].images[0],
    'https://raw.githubusercontent.com/rawfashionhub/lookbook/main/products/leather-trench-coat.jpg'
  );
  assert.equal(drafts[1].category, 'Women');
});

test('selectCatalogFilesFromTree prioritizes product catalogs and skips config files', () => {
  const { catalogFiles, imageFiles } = selectCatalogFilesFromTree([
    'package.json',
    'tsconfig.json',
    'firebase-applet-config.json',
    'data/products.json',
    'shop/catalog.csv',
    'public/products/bomber.jpg',
    'node_modules/pkg/products.json',
  ]);

  assert.deepEqual(catalogFiles, ['data/products.json', 'shop/catalog.csv']);
  assert.deepEqual(imageFiles, ['public/products/bomber.jpg']);
});

test('parseProductsFromJsonText normalizes luxury bags and footwear into Bags and Shoes categories', () => {
  const payload = JSON.stringify([
    { name: 'Belvaraw Croc Tote', category: 'leather bags', price: 390 },
    { name: 'Belvaraw Combat Boot', category: 'footwear', price: 340 },
  ]);
  const parsed = parseProductsFromJsonText(payload, ctx, []);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].category, 'Bags');
  assert.equal(parsed[1].category, 'Shoes');
});

