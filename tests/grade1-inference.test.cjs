const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {JSDOM} = require('jsdom');

test('inference supplement: power curves use the same 5% null cutoff and the stated sample sizes', () => {
  const html = readFileSync(join(__dirname,'../statistics/pre-1/inference/index.html'),'utf8');
  const dom = new JSDOM(html);
  try {
    const svg = dom.window.document.querySelector('#power-curve svg');
    // Integrate the density independently of the authored SVG. The truncated
    // tail below -8 has mass < 1e-14. The plotted cutoff uses z rounded to 1.645.
    const phiCdf = value => {
      const n = 8192, step = (value+8)/n;
      let integral = 0;
      for (let i = 0; i < n; i++) {
        const x = -8 + (i+0.5)*step;
        integral += Math.exp(-x*x/2)*step/Math.sqrt(2*Math.PI);
      }
      return integral;
    };
    const series = [...svg.querySelectorAll('polyline')];
    assert.equal(series.length,2);
    for (const [polyline,n] of [[series[0],25],[series[1],9]]) {
      const points = polyline.getAttribute('points').trim().split(/\s+/).map(pair=>pair.split(',').map(Number));
      for (const [mu,x] of [[50,45],[55,170],[60,295]]) {
        const point = points.find(([coordinate])=>coordinate===x);
        assert.ok(point, 'mean '+mu+' has a rendered coordinate');
        const plotted=(184-point[1])/150;
        const cutoff=50+1.645*10/Math.sqrt(n);
        const expected=1-phiCdf((cutoff-mu)/(10/Math.sqrt(n)));
        assert.ok(Math.abs(plotted-expected)<0.0006, 'mean '+mu+', sample size '+n);
      }
    }
    for (const label of ['5%','44.2%','80.4%']) {
      assert.ok(svg.getAttribute('aria-label').includes(label));
    }
  } finally { dom.window.close(); }
});
