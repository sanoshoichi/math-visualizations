const { test } = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {JSDOM} = require('jsdom');

test('grade 1: resizing the surviving cohort changes the numerator and denominator together', () => {
  const read = name => readFileSync(join(__dirname,'..','statistics',name),'utf8');
  const dom = new JSDOM(read('probability/index.html'), {
    url:'https://example.org/statistics/probability/#hazard', runScripts:'outside-only',
  });
  try {
    const {window} = dom;
    window.eval(read('probability.js'));
    const detail = window.document.getElementById('hazard');
    assert.equal(detail.open, true);
    const input = detail.querySelector('input');
    assert.equal(input.value, '2');
    const width = cls => Number(detail.querySelector('.'+cls).getAttribute('width'));
    for (const t of [2,0,1.3,4]) {
      input.value = String(t);
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
      // Integrate the density rather than using the plot's survival difference.
      const area = (a,b) => {
        const dx = (b-a)/10000;
        let total = 0;
        for (let i=0;i<10000;i++) total += Math.exp(-(a+(i+.5)*dx))*dx;
        return total;
      };
      const already = area(0,t), next = area(t,t+1);
      assert.ok(Math.abs(width('arrived')/320-already)<1e-8);
      assert.ok(Math.abs(width('next')/320-next)<1e-8);
      assert.ok(Math.abs(width('conditional')/320-next/(1-already))<5e-7);
      assert.ok(Math.abs(width('conditional')+width('residual')-320)<1e-10);
      assert.ok(Math.abs(width('arrived')+width('next')+width('future')-320)<1e-10);
      assert.equal(input.getAttribute('aria-valuetext'),t.toFixed(1)+'分');
      assert.match(detail.querySelector('svg').getAttribute('aria-label'),/63\.21%/);
      assert.ok(detail.querySelector('.substitution').textContent.includes(next.toFixed(4)));
    }
  } finally { dom.window.close(); }
});
