const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');

function open(t, name, script, hash = '') {
  const directory = join(__dirname, '..', 'differential-geometry', name);
  const read = path => readFileSync(join(directory, path), 'utf8');
  const { window } = new JSDOM(read('index.html'), {
    runScripts: 'outside-only', url: 'https://math.test/differential-geometry/' + name + '/' + hash
  });
  t.after(() => window.close());
  window.ResizeObserver = class { observe() {} };
  Object.defineProperties(window.SVGElement.prototype, {
    clientWidth: { value: 360 }, clientHeight: { value: 252 }
  });
  window.SVGElement.prototype.getBoundingClientRect = () => ({ width: 360, height: 252 });
  const $ = selector => window.document.querySelector(selector);
  const set = (selector, value) => {
    $(selector).value = value;
    $(selector).dispatchEvent(new window.Event('input', { bubbles: true }));
  };
  if (script) window.eval(read(script));
  else for (const s of window.document.querySelectorAll('script:not([src])')) window.eval(s.textContent);
  return { $, set };
}

function near(element, attribute, expected) {
  const n = Number(element.getAttribute(attribute));
  assert.ok(element.hasAttribute(attribute) && Math.abs(n - expected) < 1e-6, attribute + ': ' + n + ' != ' + expected);
}

test('A nonzero direction can cancel only on the spacetime scale', t => {
  const { $ } = open(t, 'three-fields');
  assert.deepEqual(['e', 'l', 'f'].map(key => Number($('#value-' + key).textContent)), [1, 0, 4]);
  near($('#bar-l'), 'x2', 170);
  $('[data-case="90,.5"]').click();
  near($('#bar-l'), 'x2', 170 - 100 / 8);
  $('[data-case="0,.1"]').click();
  near($('#bar-f'), 'x2', 170 + 100 * (100 / 9) / 12);
  assert.equal($('#value-f').textContent, '11.111');
});

test('A fixed-length field has a signed north derivative and a distinct normal component', t => {
  const { $, set } = open(t, 'covariant-derivative');
  $('#sphere-tab').click();
  for (const phi of [30, 0, -30]) {
    set('[data-input="latitude"]', phi);
    const r = phi * Math.PI / 180;
    near($('[data-part="north"]'), 'x2', 158 + 45 * Math.sin(r));
    near($('[data-part="normal"]'), 'x2', 158 - 45 * Math.cos(r));
    assert.match($('[data-coordinate-work]').textContent, new RegExp('cos\\(' + phi + '°\\)'));
  }
  set('[data-input="amplitude"]', .5);
  near($('[data-part="east"]'), 'x2', 158 + 45 * .5);
});

test('The normal curvature plot crosses zero for a saddle but not a cylinder or sphere', t => {
  const { $, set } = open(t, 'surface-curvature');
  for (const [shape, angle, k] of [['saddle',45,0],['saddle',90,-1],['cylinder',60,.25],['cylinder',90,0],['sphere',90,1]]) {
    $('[data-shape="' + shape + '"]').click();
    set('#direction', angle);
    near($('#kn-dot'), 'cx', 34 + 260 * angle / 180);
    near($('#kn-dot'), 'cy', 75 - 56 * k);
    assert.equal(Number($('#kn').textContent), k);
  }
});

test('Floor velocity rotates while body speed stays one, including straight travel', t => {
  const { $, set } = open(t, 'lie-groups', 'lie-lab.js');
  near($('[data-speed-dot]'), 'cx', 80 + 54 * Math.cos(.8 * 1.5));
  set('#twist-heading', 90);
  for (const omega of [0, -.8]) {
    set('#twist-omega', omega);
    const theta = Math.PI / 2 + omega * 1.5;
    near($('[data-speed-dot]'), 'cx', 80 + 54 * Math.cos(theta));
    near($('[data-speed-dot]'), 'cy', 91 - 54 * Math.sin(theta));
    assert.match($('[data-speed-norm]').textContent, /90 × π/);
  }
});

test('Transport distinguishes zero area, a flat sector and spherical excess', t => {
  const { $, set } = open(t, 'general-relativity', '../../assets/curvature-lab.js');
  const work = key => $('#tc-' + key + ' [data-lab-work]').textContent;
  const rad = Math.PI / 180;
  const area = 55 * rad * (Math.cos(50 * rad) - Math.cos(82 * rad));
  assert.ok(work('riemann').includes(area.toFixed(3) + ' rad'));
  set('#tc-riemann [data-theta-span]', 0);
  assert.match(work('riemann'), /面積で割れません/);
  set('#tc-riemann [data-geometry]', 'plane');
  assert.match(work('riemann'), /面積があっても/);
  set('#tc-derivative [data-location]', 90);
  assert.match(work('derivative'), /赤道/);
  set('#tc-scalar [data-radius]', .5);
  assert.ok(work('scalar').includes((Math.PI * Math.sin(1.1)).toFixed(3)));
  set('#tc-scalar [data-plane]', 1);
  assert.ok(work('scalar').includes((2 * Math.PI * .55).toFixed(3)));
});

test('The horizontal projection is signed; the latitude acceleration vanishes only at the equator', t => {
  const projection = open(t, 'foundations', 'figures.js', '#4');
  for (const angle of [0, 60, 90, 180]) {
    projection.set('#control', angle);
    near(projection.$('[data-projection] circle'), 'cx', 180 + 65 * Math.cos(angle * Math.PI / 180));
  }
  const latitude = open(t, 'foundations', 'figures.js', '#10');
  for (const angle of [0, 45, 70]) {
    latitude.set('#control', angle);
    near(latitude.$('[data-acceleration] line'), 'x2', 225 + 40 * Math.tan(angle * Math.PI / 180));
  }
});
