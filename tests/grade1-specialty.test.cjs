const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {JSDOM} = require('jsdom');

function lesson(name, callback) {
  const path = join(__dirname, '..', 'statistics', 'grade-1', name, 'index.html');
  const dom = new JSDOM(readFileSync(path, 'utf8'));
  try { callback(dom.window.document); }
  finally { dom.window.close(); }
}
function closeTo(actual, expected) {
  assert.ok(Math.abs(actual-expected) < 1e-5, actual + ' ≠ ' + expected);
}
const numeric = (element, attr) => Number(element.getAttribute(attr));
const vertices = path => [...path.getAttribute('d').matchAll(/[ML]([0-9.]+) ([0-9.]+)/g)]
  .map(match => [Number(match[1]), Number(match[2])]);

test('science: equal-scale Gaussian contour follows the covariance example', () => lesson('science', doc => {
  const figure = doc.querySelector('#multivariate-normal figure');
  const ellipse = figure.querySelector('ellipse');
  const [majorStart, majorEnd] = vertices(figure.querySelector('.plot-primary'));
  const [minorStart, minorEnd] = vertices(figure.querySelector('.plot-secondary'));
  const mm = px => px / 45;
  // Evaluate a^T Σ a independently using the raw measurement covariance matrix.
  function projectedVariance([x,y]) { return 4*x*x + 6*x*y + 4*y*y; }
  const unit = 1/Math.sqrt(2);
  closeTo(mm(numeric(ellipse,'rx')), Math.sqrt(projectedVariance([unit,unit])));
  closeTo(mm(numeric(ellipse,'ry')), Math.sqrt(projectedVariance([unit,-unit])));
  closeTo((majorEnd[1]-majorStart[1])/(majorEnd[0]-majorStart[0]), -1);
  closeTo((minorEnd[1]-minorStart[1])/(minorEnd[0]-minorStart[0]), 1);
  assert.match(figure.querySelector('figcaption').textContent, /同じ目盛り/);
}));

test('science: AR keeps propagating a shock while MA loses it after one lag', () => lesson('science', doc => {
  const figure = doc.querySelector('#time-series figure');
  const ar = vertices(figure.querySelector('.plot-primary'));
  const ma = vertices(figure.querySelector('.plot-secondary'));
  const innovation = [10,0,0,0];
  assert.equal(ar.length, innovation.length);
  assert.equal(ma.length, innovation.length);
  for (let t=0; t<innovation.length; t++) {
    const arValue = innovation.slice(0,t+1).reduce((sum,shock,i) => sum + shock * (3/5)**(t-i),0);
    const maValue = innovation[t] + (3/5)*(innovation[t-1] ?? 0);
    for (const [x,y] of [ar[t],ma[t]]) {
      closeTo((x-65)/80,t);
      assert.ok(y>=70 && y<=200);
    }
    closeTo((200-ar[t][1])/13,arValue);
    closeTo((200-ma[t][1])/13,maValue);
  }
}));

test('science: a group mean can exceed its control limit without being outside the item specification', () => lesson('science', doc => {
  const figure = doc.querySelector('#quality figure');
  const [control,spec] = ['.plot-primary','.plot-secondary'].map(selector => {
    const match = figure.querySelector(selector).getAttribute('d').match(/^M([\d.]+) [\d.]+H([\d.]+)/);
    return match.slice(1).map(p=>10+(Number(p)-190)/270);
  });
  const meanVariance = Array.from({length:4}, () => .01/16).reduce((a,b)=>a+b,0);
  closeTo(control[0],10-3*Math.sqrt(meanVariance));
  closeTo(control[1],10+3*Math.sqrt(meanVariance));
  closeTo(spec[0],9.6);
  closeTo(spec[1],10.4);
  const observed = 10+(numeric(figure.querySelector('circle'),'cx')-190)/270;
  closeTo(observed,10.17);
  assert.ok(control[1]<observed && observed<spec[1]);
}));

test('medical: censoring reduces the next risk set but does not create a KM step', () => lesson('medical', doc => {
  const figure = doc.querySelector('#survival figure');
  const steps = [...figure.querySelector('.plot-primary').getAttribute('d').matchAll(/H([\d.]+)V([\d.]+)/g)];
  // One subject has an event at each of months 1 and 3; the other three are censored.
  const subjects = [{end:1,event:true},{end:2,event:false},{end:3,event:true},{end:4,event:false},{end:4,event:false}];
  const eventTimes = subjects.filter(s=>s.event).map(s=>s.end);
  assert.equal(steps.length, eventTimes.length);
  let survival = 1;
  for (let i=0; i<eventTimes.length; i++) {
    const t = eventTimes[i];
    const onStudy = subjects.filter(s=>s.end>=t);
    survival *= onStudy.filter(s=>!(s.end===t && s.event)).length / onStudy.length;
    closeTo((Number(steps[i][1])-62)/68,t);
    closeTo((204-Number(steps[i][2]))/150,survival);
  }
  const mark = figure.querySelector('.plot-cross').getAttribute('d').match(/^M([\d.]+) ([\d.]+)H([\d.]+)/);
  closeTo(((Number(mark[1])+Number(mark[3]))/2-62)/68,2);
  closeTo((204-Number(mark[2]))/150,4/5);
  closeTo(survival,8/15);
}));

test('medical: ROC coordinates use the same true-status denominator at both thresholds', () => lesson('medical', doc => {
  const figure = doc.querySelector('#diagnostics #medical-roc-title').closest('figure');
  const points = [...figure.querySelectorAll('circle')];
  const thresholds = [{falsePositive:10,truePositive:40},{falsePositive:20,truePositive:45}];
  assert.equal(points.length,thresholds.length);
  for (let i=0; i<points.length; i++) {
    closeTo((numeric(points[i],'cx')-64)/190,thresholds[i].falsePositive/50);
    closeTo((220-numeric(points[i],'cy'))/190,thresholds[i].truePositive/50);
  }
  assert.match(figure.querySelector('figcaption').textContent,/未知の中間点や曲線全体を表してはいません/);
}));

test('science and medical textbook figures and video alternatives have accessible labels', () => {
  for (const [name, count] of [['science',7],['medical',9]]) lesson(name, doc => {
    const sections = [...doc.querySelectorAll('main > section[data-topic]')];
    assert.equal(sections.length,count);
    for (const section of sections) {
      assert.ok(section.querySelector('.section-question').textContent.length>12,section.id);
      assert.ok(section.querySelectorAll('h3').length>=2,section.id);
      assert.ok(section.querySelector('.film-transcript'),section.id);
    }
    for (const svg of doc.querySelectorAll('.specialty-figure svg[role="img"]')) {
      for (const id of svg.getAttribute('aria-labelledby').split(' ')) {
        assert.ok(svg.querySelector('#'+id)?.textContent.trim(),id);
      }
    }
  });
});
