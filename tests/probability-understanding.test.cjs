const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

const root = join(__dirname, '..');
const load = p => readFileSync(join(root, p),'utf8');
const path = 'statistics/probability/index.html';

test('all 21 probability distribution examples evaluate a quantity before the video', () => {
  const { document } = new JSDOM(load(path)).window;
  const entries = [...document.querySelectorAll('#guide > details[id]')];
  assert.equal(entries.length, 21);
  for (const entry of entries) {
    const example = entry.querySelector(':scope > .distribution-formulas .dist-example');
    assert.ok(example, entry.id);
    assert.match(example.textContent, /^\s*例：/u, entry.id);
    assert.ok(example.querySelectorAll('[data-tex]').length >= 2, entry.id);
    assert.match(example.textContent, /[=≈\\]/u, entry.id);
  }
  assert.match(document.querySelector('#negative-binomial').textContent, /総試行数.*失敗数/su);
});

test('the probability labs update from the stated inputs and disclose density versus survival', () => {
  const dom = new JSDOM(load(path), {
    runScripts: 'outside-only', url: 'https://math.test/statistics/probability/#hazard'
  });
  const { window } = dom;
  window.eval(load('statistics/probability.js'));
  const { document } = window;
  const byId = id => document.getElementById(id);
  const slide = (node, val) => {
    node.value = val;
    node.dispatchEvent(new window.Event('input'));
  };
  // Count outcomes directly rather than reusing the diagram's PMF routine.
  let exact = 0;
  let cumulative = 0;
  for (let outcome = 0; outcome < 256; outcome++) {
    const heads = outcome.toString(2).split('1').length - 1;
    if (heads === 3) exact++;
    if (heads <= 3) cumulative++;
  }
  assert.equal(byId('mass-value').value, 'P(X = 3) ≈ ' + (exact / 256).toFixed(4));
  assert.equal(byId('step-value').value, 'P(X ≤ 3) ≈ ' + (cumulative / 256).toFixed(4));
  slide(byId('coin-p'), '0.25');
  slide(byId('coin-k'), '0');
  assert.equal(byId('mass-value').value, 'P(X = 0) ≈ ' + (0.75 ** 8).toFixed(4));
  slide(byId('coin-k'), '8');
  assert.match(byId('step-value').value, /1\.0000$/);

  slide(byId('rate'), '2');
  slide(byId('time'), '0');
  assert.match(byId('density-value').value, /2\.0000$/);
  assert.match(byId('cdf-value').value, /0\.0000$/);
  slide(byId('time'), '1');
  const survival = 1 / Math.E ** 2; // P(no arrivals in a 1-minute interval at rate 2)
  assert.equal(byId('density-value').value, 'f(1.0) ≈ ' + (2 * survival).toFixed(4));
  assert.equal(byId('cdf-value').value, 'F(1.0) ≈ ' + (1 - survival).toFixed(4));
  assert.ok(byId('wait-work').textContent.includes('S(1.0) = 1 − F(1.0)'));
  assert.ok(byId('wait-work').textContent.includes('≈ ' + survival.toFixed(4)));
  assert.ok(byId('hazard').open);
  assert.equal(byId('chapter-select').value, 'waiting');
  for (const elapsed of ['0','4']) {
    slide(document.querySelector('.survivor input'), elapsed);
    assert.match(document.querySelector('.survivor .substitution').textContent, /63\.21%/);
  }
  window.close();
});
