const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function read(path) {
  return readFileSync(join(__dirname, '..', 'relativity', path), 'utf8');
}

function openDiagram(t) {
  const dom = new JSDOM(read('special/index.html'), { runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.ResizeObserver = class { observe() {} };
  window.SVGElement.prototype.getBoundingClientRect = () => ({ width: 300 });
  window.eval(read('special/spacetime.js'));
  const node = id => window.document.getElementById(id);
  const set = beta => {
    node('speed').value = String(beta);
    node('speed').dispatchEvent(new window.Event('input'));
  };
  return { node, set };
}

test('the train calculation substitutes the current β for both events and each difference', t => {
  const { node, set } = openDiagram(t);
  const text = id => node(id).textContent;
  assert.match(text('factor-work'), /1 − 0\.60².*1\.25/);
  assert.ok(text('f-work').includes('1.25 × (0 − 0.60 × 2)'));
  assert.ok(text('e-work').includes('1.25 × (3.25 − 0.60 × 2.75)'));
  assert.ok(text('difference-work').includes('1.25 × (1.25 − 0.60 × 2.75)'));
  assert.ok(text('difference-work').includes('1.25 × (−0.40) ≈ −0.50 秒'));
  assert.equal(text('coord-f'), '(−1.50, 2.50)');
  assert.equal(text('coord-e'), '(1.00, 2.00)');

  node('simultaneous-speed').click();
  assert.ok(text('difference-work').includes('1.25 − (5/11) × 2.75'));
  assert.ok(text('difference-work').includes('(1.25 − 1.25)'));
  assert.match(text('factor-work'), /1 − \(5\/11\)²/);
  assert.equal(text('delta-t'), '0');
  assert.equal(text('delta-x'), '+' + Math.sqrt(6).toFixed(2));
  assert.equal(Number(node('sign-marker').getAttribute('cy')), 91);
  assert.match(text('plot-reading'), /線上/);
  assert.match(text('event-order'), /同時/);
  for (const offset of [-1e-6, 1e-6]) {
    set(5/11 + offset);
    assert.match(text('delta-t'), offset < 0 ? /^\+/ : /^−/);
    assert.match(text('event-order'), offset < 0 ? /F が E/ : /E が F/);
  }
  node('example-speed').click();
  assert.equal(text('delta-t'), '−0.50');
});

test('train chart, elapsed times and the sign of the order agree at both endpoints', t => {
  const { node, set } = openDiagram(t);
  // β=4/5 gives γ=5/3: Δx′=(11/4−1)·5/3, Δt′=(5/4−11/5)·5/3.
  const rows = [[0, '+2.75', '+1.25', 47, 31, /上側/], [.8, '+2.92', '−1.58', 299, 136.6, /下側/]];
  for (const [beta, x, time, cx, cy, side] of rows) {
    set(beta);
    assert.equal(node('delta-x').textContent, x);
    assert.equal(node('delta-t').textContent, time);
    assert.match(node('plot-reading').textContent, side);
    assert.equal(Number(node('sign-marker').getAttribute('cx')), cx);
    assert.ok(Math.abs(Number(node('sign-marker').getAttribute('cy')) - cy) < 1e-8);
    assert.match(node('spacetime').textContent, /F と同時/);
  }
  // The train moves to the right. A negative slider assignment must clamp to rest.
  set(-.7);
  assert.equal(node('speed').value, '0');
  assert.equal(node('delta-t').textContent, '+1.25');
});

test('the old diagram can still run if its cached HTML lacks the sign plot', t => {
  const { node, set } = openDiagram(t);
  node('plot-reading').remove();
  node('sign-marker').remove();
  const oldPlot = node('spacetime').innerHTML;
  set(.3);
  assert.equal(node('delta-t').textContent, '+0.45');
  assert.notEqual(node('spacetime').innerHTML, oldPlot);
});
