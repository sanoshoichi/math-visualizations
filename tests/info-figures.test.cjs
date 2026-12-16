const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { JSDOM } = require('jsdom');

test('information geometry: exact projection, distribution tails and paired KL markers', () => {
  const read = name => readFileSync(join(__dirname, '../information-geometry', name), 'utf8');
  const { window } = new JSDOM(read('index.html'), { runScripts: 'outside-only' });
  const $ = selector => window.document.querySelector(selector);
  const change = (input, value) => {
    input.value = String(value);
    input.dispatchEvent(new window.Event('input'));
  };
  // jsdom does not expose SVGPointList.
  Object.defineProperty(window.SVGElement.prototype, 'points', {
    get() {
      const v = this.getAttribute('points').split(/[\s,]+/).map(Number);
      return {getItem: i => ({x:v[2*i], y:v[2*i+1]})};
    }
  });
  for (const name of ['information-examples', 'distribution-labs', 'kl-comparison']) {
    window.eval(read(name + '.js'));
  }
  const value = key => Number($('[data-kl="' + key + '"]').textContent);
  const a = $('#projection-candidate');
  const r = $('#projection-fixed');
  assert.equal(value('minimum'), Number((.45*Math.log(.45/.20)+.55*Math.log(.55/.80)).toFixed(6)));
  assert.equal(value('full'), value('sum'));
  $('[data-match-optimum]').click();
  assert.equal(a.valueAsNumber, .375);
  assert.ok(a.validity.valid);
  assert.equal(value('move'), 0);
  assert.equal(value('full'), value('minimum'));
  change(r, .20);
  assert.equal(value('full'), 0);
  change(a, .02);
  assert.equal(value('full'), value('move'));
  assert.ok(value('full') > 0);

  // Direct sum of exp(-λ)λ^j/j! for j≥19 at the two limits and the default.
  for (const [mean, expected] of [[.25, '2.359e-29'], [3, '5.588e-10'], [10, '7.187e-3']]) {
    change($('#poisson-mean'), mean);
    assert.ok($('#poisson-lab [data-values]').textContent.endsWith(expected));
  }
  change($('#four-a'), .53);
  assert.equal($('#four-lab [data-share]:last-child strong').textContent, '0.02');

  const figs = window.document.querySelectorAll('[data-kl-compare]');
  assert.equal(figs.length, 6);
  for (const fig of figs) {
    const input = fig.querySelector('input');
    const readPair = () => fig.querySelector('.kl-pair').textContent.split('\n');
    change(input, 1);
    const before = readPair();
    fig.querySelector('.kl-opposite button').click();
    const after = readPair();
    assert.equal(input.valueAsNumber, -1);
    assert.equal(before[0].slice(1), after[1].slice(1));
    assert.equal(before[1].slice(1), after[0].slice(1));
    assert.equal(before[2], after[2]);
    const {x,y} = fig.querySelector('polyline').points.getItem(40);
    assert.ok(fig.querySelector('[data-opposite]').getAttribute('d').startsWith('M'+x+' '+y+' '));
    change(input, 0);
    assert.match(readPair().at(-1), /極限/);
    assert.doesNotMatch(fig.textContent, /NaN|Infinity/);
  }
  window.close();
});
