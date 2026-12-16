const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

test('the probability lesson offers inline video and a readable alternative without autoplay', () => {
  const chapter = join(__dirname, '../statistics/pre-1/probability');
  const dom = new JSDOM(readFileSync(join(chapter, 'index.html'), 'utf8'));
  const doc = dom.window.document;
  const video = doc.querySelector('#video video[controls][playsinline][preload="none"]:not([autoplay])');
  assert.ok(video);
  const source = video.querySelector('source[type="video/mp4"]').getAttribute('src');
  assert.equal(doc.querySelector('#video figcaption a').getAttribute('href'), source);
  assert.equal(readFileSync(join(chapter, source)).toString('ascii', 4, 8), 'ftyp');
  assert.equal(readFileSync(join(chapter, video.getAttribute('poster'))).readUInt16BE(), 0xffd8);
  assert.ok(doc.getElementById(video.getAttribute('aria-labelledby')).textContent.trim());
  const text = doc.getElementById(video.getAttribute('aria-details'));
  assert.ok(text.matches('details') && text.querySelector('summary'));
  assert.match(text.textContent, /正規近似/);
  assert.match(text.textContent, /ポアソン近似/);
  dom.window.close();
});
