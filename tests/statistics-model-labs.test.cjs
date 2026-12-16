const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {JSDOM} = require('jsdom');

const read = name => readFileSync(join(__dirname, '..', 'statistics', name), 'utf8');
const close = (actual, expected, tolerance = 1e-9) => assert.ok(
  Math.abs(actual - expected) < tolerance, actual + ' != ' + expected);

function withLab(chapter, id, check) {
  const dom = new JSDOM(read('pre-1/' + chapter + '/index.html'), {runScripts: 'outside-only'});
  try {
    const {window} = dom;
    const lab = window.document.getElementById(id);
    assert.ok(lab.querySelector('[data-control]').hidden, 'without JS there is no dead slider');
    check({lab, window, start: () => {
      window.eval(read('model-labs.js'));
      window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
      assert.equal(lab.querySelector('[data-control]').hidden, false);
    }});
  } finally {
    dom.window.close();
  }
}

function move(window, input, value) {
  input.value = String(value);
  input.dispatchEvent(new window.Event('input', {bubbles: true}));
}

function fit(rows, responses) {
  // Independent small OLS refit: form the normal equations and solve them
  // by elimination. It does not use the Cook or deleted-residual formulas.
  const cols = rows[0].length;
  const aug = Array.from({length: cols}, (_, j) => {
    const col = rows.map(row => row[j]);
    const sprod = x => col.reduce((sum, v, i) => sum + v * x[i], 0);
    return [...Array.from({length: cols}, (_, k) => sprod(rows.map(row => row[k]))), sprod(responses)];
  });
  for (let j = 0; j < cols; j++) {
    const pivot = aug[j][j];
    for (let k = j; k <= cols; k++) aug[j][k] /= pivot;
    for (let i = 0; i < cols; i++) {
      if (i === j) continue;
      const factor = aug[i][j];
      for (let k = j; k <= cols; k++) aug[i][k] -= factor * aug[j][k];
    }
  }
  const coefficients = aug.map(row => row[cols]);
  return x => x.reduce((sum, v, j) => sum + v * coefficients[j], 0);
}

test('leverage lab matches an actual OLS refit, then updates the deleted prediction and Cook measure together', () => {
  withLab('regression', 'leverage-controls', ({lab, window, start}) => {
    assert.match(lab.querySelector('[data-deleted]').textContent, /= 4 MPa/);
    start();
    const input = lab.querySelector('input');
    assert.equal(input.value, '0.5');

    const u = [2,-2,1,-1,0,0,0,0,0,0];
    const v = [0,0,0,0,1,-1,0,0,0,0];
    const rows = u.map((x,i) => [1,x,v[i]]);
    const residuals = [2,1.2,-1.2,.4,-.4,-.4,-.4 + Math.sqrt(10),-.4 - Math.sqrt(10),-.4,-.4];
    const y = u.map((x,i) => 5 + x + v[i] + residuals[i]);
    const fullFit = fit(rows, y);
    const withoutFirstFit = fit(rows.slice(1), y.slice(1));
    const refitResidual = y[0] - withoutFirstFit(rows[0]);
    const mse = rows.reduce((sum, x, i) => sum + (y[i] - fullFit(x)) ** 2, 0) / 7;
    const cookByRefit = rows.reduce((sum,x) => sum + (fullFit(x) - withoutFirstFit(x)) ** 2, 0) / (3 * mse);
    close(mse, 4);
    close(refitResidual, 4);
    close(cookByRefit, 2 / 3);
    close(Number(lab.querySelector('[data-leverage-bar]').getAttribute('width')) / 22, refitResidual);
    assert.match(lab.querySelector('[data-cook]').textContent, new RegExp(cookByRefit.toFixed(3) + '$'));

    for (const [h, deleted, cook] of [[.1, 20 / 9, '0.041'], [.2, 2.5, '0.104'], [.8, 10, '6.667']]) {
      move(window,input,h);
      close(Number(lab.querySelector('[data-leverage-bar]').getAttribute('width')) / 22, deleted);
      assert.equal(lab.querySelector('[data-h]').textContent, String(h));
      assert.ok(lab.querySelector('[data-deleted]').textContent.includes('(1 − ' + h + ')'));
      assert.ok(lab.querySelector('[data-cook]').textContent.endsWith(cook));
      assert.equal(input.getAttribute('aria-valuetext'), 'てこ比 ' + h);
    }
  });
});

test('ROC lab retains inclusive thresholds, updates all counts and moves the point without changing the AUC', () => {
  withLab('multivariate', 'roc-threshold', ({lab, window, start}) => {
    assert.match(lab.querySelector('svg').getAttribute('aria-label'), /しきい値0\.5/);
    start();
    const input = lab.querySelector('input');
    const svg = lab.querySelector('svg');
    const point = lab.querySelector('[data-roc-point]');
    const table = lab.closest('section').querySelector('[data-roc-table]');
    const path = svg.querySelector('path').getAttribute('d');
    assert.equal(input.value,'0.5');
    const cases = [
      [0.5, [2,0,1,1], [149,24]], [1, [0,2,0,2], [45,164]],
      [0.9,[1,1,0,2],[45,94]], [0.8,[1,1,0,2],[45,94]],
      [0.7,[1,1,1,1],[149,94]], [0.6,[2,0,1,1],[149,24]],
      [0.1,[2,0,2,0],[253,24]], [0,[2,0,2,0],[253,24]]
    ];
    for (const [threshold, [tp,fn,fp,tn], [cx,cy]] of cases) {
      move(window,input,threshold);
      assert.deepEqual([...table.querySelectorAll('[data-roc-count]')].map(c => +c.textContent[0]), [tp,fn,fp,tn]);
      assert.deepEqual([+point.getAttribute('cx'),+point.getAttribute('cy')], [cx,cy]);
      assert.equal(svg.querySelector('path').getAttribute('d'),path);
      assert.ok(svg.getAttribute('aria-label').includes('面積は0.75'));
      assert.equal(input.getAttribute('aria-valuetext'),'しきい値 ' + threshold);
      assert.equal(lab.querySelector('[data-roc-tpr]').textContent,'真陽性率：' + tp + ' ÷ (' + tp + ' + ' + fn + ') = ' + tp/2);
      assert.equal(lab.querySelector('[data-roc-fpr]').textContent,'偽陽性率：' + fp + ' ÷ (' + fp + ' + ' + tn + ') = ' + fp/2);
    }
  });
});

test('classification snapshot puts each boundary on the same data axis', () => {
  const dom = new JSDOM(read('grade-1/applied-common/index.html'));
  try {
    const fig = dom.window.document.querySelector('#classification-two-boundaries');
    const [axis, lda, svm] = [...fig.querySelectorAll('path')];
    assert.match(axis.getAttribute('d'),/H299$/);
    const asX = element => Number(element.getAttribute('d').match(/^M(\d+) /)[1]);
    const plotOrigin = +fig.querySelector('circle').getAttribute('cx');
    const markerAtEleven = +[...fig.querySelectorAll('rect')].at(-1).getAttribute('x') + 4;
    const plotUnit = (markerAtEleven - plotOrigin) / 11;
    const a = [0,1,8], b = [9,10,11];
    const mean = values => values.reduce((sum,v) => sum+v,0) / values.length;
    const ldaThreshold = (mean(a) + mean(b)) / 2;
    const svmThreshold = (Math.max(...a) + Math.min(...b)) / 2;
    close((asX(lda) - plotOrigin) / plotUnit, ldaThreshold);
    close((asX(svm) - plotOrigin) / plotUnit, svmThreshold);
    assert.ok(ldaThreshold < 8 && 8 < svmThreshold, 'x=8 lands on different sides of the two boundaries');
  } finally { dom.window.close(); }
});

test('forecast snapshot places each AR(1) prediction on its time and mean scales', () => {
  const dom = new JSDOM(read('pre-1/multivariate/index.html'));
  try {
    const fig = dom.window.document.querySelector('#forecast-after-eight');
    const [axis, _grid, walk, _ar] = [...fig.querySelectorAll('path')];
    assert.match(axis.getAttribute('d'), /V130/);
    assert.match(walk.getAttribute('d'),/^M55 34H/);
    const dots=[...fig.querySelectorAll('circle')];
    assert.equal(dots.length,5);
    for (let h=0; h<=4; h++) {
      const plotX = +dots[h].getAttribute('cx');
      const plotY = +dots[h].getAttribute('cy');
      close((plotX-55)/53.5,h);
      close((130-plotY)/12, 8 / (2 ** h));
    }
  } finally { dom.window.close(); }
});
