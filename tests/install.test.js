const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const pngSize = (file) => {
  const png = fs.readFileSync(path.join(root, file));
  return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
};

test('可以安裝到主畫面：manifest、圖示和 CSP 一致', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /manifest-src 'self'/); // 少了它，default-src 'none' 會擋掉 manifest
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './'); // 架設在子目錄也要能用
  for (const icon of manifest.icons) assert.equal(pngSize(icon.src), icon.sizes);
  assert.equal(pngSize('img/apple-touch-icon.png'), '180x180');
});
