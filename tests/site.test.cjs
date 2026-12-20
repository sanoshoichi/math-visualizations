const assert = require('node:assert/strict');
const { readdirSync, readFileSync, statSync } = require('node:fs');
const { join, resolve, relative, sep } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { JSDOM, ResourceLoader, VirtualConsole } = require('jsdom');
const katex = require('katex');

const root = resolve(__dirname, '..');
const base = new URL('https://math.test/math-visualizations/');
const archive = 'differential-geometry/general-relativity/backup/index.html';
const archivedAssets = 'assets/eman-archive/';
const katexURL = 'https://cdn.jsdelivr.net/npm/katex@0.16.22/dist/katex.min.js';

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.name.startsWith('.') || ['node_modules', 'tests'].includes(entry.name)) return [];
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : [relative(root, path).split(sep).join('/')];
  });
}

function nodes(doc, selector) {
  const matches = [...doc.querySelectorAll(selector)];
  for (const template of doc.querySelectorAll('template')) {
    matches.push(...nodes(template.content, selector));
  }
  return matches;
}

function localPath(url) {
  if (url.origin !== base.origin) return null;
  assert.ok(url.pathname.startsWith(base.pathname), url.href + ' escapes the project path');
  const path = decodeURIComponent(url.pathname.slice(base.pathname.length));
  const file = resolve(root, path);
  assert.ok(file === root || file.startsWith(root + sep), url.href);
  return statSync(file).isDirectory() ? join(file, 'index.html') : file;
}

const pages = new Map(files(root).filter(path => path.endsWith('.html')).map(path => {
  const url = new URL(path.endsWith('/index.html') || path === 'index.html'
    ? path.slice(0, -'index.html'.length) : path, base);
  const dom = new JSDOM(readFileSync(join(root, path), 'utf8'), { url: url.href });
  return [path, dom];
}));

function targetExists(path, id) {
  const doc = pages.get(path)?.window.document;
  if (!doc) return false;
  if (doc.getElementById(id)) return true;
  if (path === 'differential-geometry/foundations/index.html') {
    return nodes(doc, 'template[data-chapter]').some(node => node.dataset.chapter === id);
  }
  if (path === archive) {
    // The archived chapter selector is populated by JavaScript. The runtime
    // test below exercises its numeric fragment convention.
    return /^(?:[1-9]|1[0-6])$/.test(id) && !!doc.getElementById('topic');
  }
  if (path === 'differential-geometry/covariant-derivative/index.html') {
    return ['circle', 'sphere'].includes(id) && !!doc.getElementById(id + '-panel');
  }
  return false;
}

test('internal navigation reaches every current lesson', () => {
  const visited = new Set();
  function visit(path) {
    if (visited.has(path) || !pages.has(path)) return;
    visited.add(path);
    const { document } = pages.get(path).window;
    for (const link of nodes(document, 'a[href]')) {
      try {
        const file = localPath(new URL(link.getAttribute('href'), document.URL));
        if (file) visit(relative(root, file));
      } catch {
        // The page-level link test reports the bad URL and its source.
      }
    }
  }
  visit('index.html');
  const lessons = [...pages].filter(([path, dom]) =>
    path !== archive && !dom.window.document.querySelector('meta[http-equiv="refresh"]'));
  assert.deepEqual(lessons.map(([path]) => path).filter(path => !visited.has(path)), []);
});

for (const [path, dom] of pages) {
  const doc = dom.window.document;
  const redirect = doc.querySelector('meta[http-equiv="refresh"]');
  test(path + ' links and markup', () => {
    const errors = [];
    const ids = [...doc.querySelectorAll('[id]')].map(node => node.id);
    assert.equal(new Set(ids).size, ids.length, 'duplicate IDs');
    assert.ok(doc.title.trim(), 'missing title');
    assert.equal(doc.documentElement.lang, 'ja');
    assert.ok(doc.querySelector('meta[name="viewport"]'), 'missing viewport');
    if (!redirect && path !== archive) assert.equal(doc.querySelectorAll('h1').length, 1, 'one h1');
    const references = nodes(doc, 'a[href], link[href], script[src], img[src], source[src]')
      .map(n => n.getAttribute('href') ?? n.getAttribute('src'));
    if (redirect) references.push(redirect.content.match(/;\s*url\s*=\s*(.+)$/i)?.[1]);
    for (const ref of references) {
      try {
        assert.ok(ref, 'empty reference');
        const url = new URL(ref, doc.URL);
        const file = localPath(url);
        if (!file) continue;
        assert.ok(statSync(file).isFile());
        if (url.hash && file.endsWith('.html')) {
          assert.ok(targetExists(relative(root, file), decodeURIComponent(url.hash.slice(1))), 'unknown anchor');
        }
      } catch (error) {
        errors.push(ref + ': ' + error.message);
      }
    }
    if (path !== archive) {
      for (const tab of doc.querySelectorAll('[role="tab"]')) {
        const panel = doc.getElementById(tab.getAttribute('aria-controls'));
        if (panel?.getAttribute('role') !== 'tabpanel') errors.push('invalid tab panel: ' + tab.id);
      }
    }
    assert.deepEqual(errors, []);
  });

  if (redirect) continue;
  test(path + ' TeX and inline JavaScript', () => {
    const errors = [];
    const formulas = new Set(nodes(doc, '[data-tex]').map(node => node.dataset.tex));
    for (const tex of formulas) {
      try {
        katex.renderToString(tex, { throwOnError: true, strict: 'ignore' });
      } catch (error) {
        errors.push(error.message + ' | ' + tex.slice(0, 150));
      }
    }
    for (const script of doc.querySelectorAll('script:not([src])')) {
      if (!script.type || script.type === 'text/javascript') {
        new vm.Script(script.textContent, { filename: path });
      }
    }
    assert.deepEqual(errors, []);
  });
}

test('local classic scripts compile', () => {
  for (const path of files(root).filter(path => path.endsWith('.js') && !path.startsWith(archivedAssets))) {
    new vm.Script(readFileSync(join(root, path), 'utf8'), { filename: path });
  }
});

class SiteResources extends ResourceLoader {
  fetch(rawURL) {
    const url = new URL(rawURL);
    if (url.href === katexURL) {
      return Promise.resolve(readFileSync(require.resolve('katex/dist/katex.min.js')));
    }
    const file = localPath(url);
    return file ? Promise.resolve(readFileSync(file)) : null;
  }
}

async function runPage(path, run) {
  const source = pages.get(path).window.document;
  const console = new VirtualConsole();
  const errors = [];
  console.on('jsdomError', error => errors.push(error.message));
  console.on('error', (...args) => errors.push(args.map(String).join(' ')));
  const dom = new JSDOM(readFileSync(join(root, path), 'utf8'), {
    url: source.URL,
    resources: new SiteResources(),
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole: console,
    beforeParse(window) {
      window.ResizeObserver = class {
        observe() {}
        disconnect() {}
        unobserve() {}
      };
      window.HTMLElement.prototype.scrollIntoView = function () {};
      window.SVGElement.prototype.getComputedTextLength = function () {
        return this.textContent.length * 7;
      };
      Object.defineProperty(window.SVGElement.prototype, 'points', {
        get() {
          const values = (this.getAttribute('points') ?? '').trim().split(/[\s,]+/).map(Number);
          return { getItem: index => ({ x: values[2 * index], y: values[2 * index + 1] }) };
        },
      });
      window.SVGElement.prototype.getBoundingClientRect = () => ({ width: 360, height: 180 });
      Object.defineProperty(window.SVGElement.prototype, 'clientWidth', { get: () => 360 });
      Object.defineProperty(window.SVGElement.prototype, 'clientHeight', { get: () => 180 });
    },
  });
  try {
    await new Promise(done => dom.window.addEventListener('load', done, { once: true }));
    await run(dom.window);
    assert.deepEqual(errors, []);
  } finally {
    dom.window.close();
  }
}

function setRange(window, input, value) {
  input.value = String(value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
}

function changeHash(window, hash) {
  window.history.replaceState(null, '', '#' + hash);
  window.dispatchEvent(new window.HashChangeEvent('hashchange'));
}

const get = (window, selector) => window.document.querySelector(selector);

for (const [path, dom] of pages) {
  if (dom.window.document.querySelector('meta[http-equiv="refresh"]')) continue;
  test(path + ' renders and handles sliders', async () => {
    await runPage(path, window => {
      const doc = window.document;
      const badNumbers = /\b(?:NaN|Infinity|undefined)\b/;
      for (const slider of doc.querySelectorAll('input[type="range"]')) {
        const initial = slider.value;
        for (const value of [slider.min || 0, slider.max || 100, initial]) {
          setRange(window, slider, value);
          const readouts = [...doc.querySelectorAll('output, svg polyline, svg path')];
          for (const element of readouts) {
            const result = element.getAttribute('d') ?? element.getAttribute('points') ?? element.textContent;
            assert.doesNotMatch(result, badNumbers, (slider.id || slider.outerHTML) + ' at ' + value);
          }
        }
      }
      assert.equal(doc.querySelectorAll('.math-error').length, 0);
      if (path === 'information-geometry/index.html') checkNormal(window);
      if (path === archive || path === 'differential-geometry/foundations/index.html') {
        const count = doc.querySelector('#topic').options.length;
        assert.equal(count, 16);
        for (let chapter = 1; chapter <= count; chapter++) {
          changeHash(window, chapter);
          assert.ok(get(window, '#title').textContent.startsWith(chapter + '. '));
          assert.equal(doc.querySelectorAll('.math-error').length, 0, 'chapter ' + chapter);
        }
      }
    });
  });
}

function checkNormal(window) {
  changeHash(window, 'normal-distance-bound');
  assert.equal(get(window, '#chapter-select').value, 'normal-sphere');
  assert.equal(get(window, '#normal-course').hidden, false);
  setRange(window, get(window, '#normal-sigma'), 2);
  assert.equal(get(window, '[data-normal-length-mu]').textContent, (1 / 2).toFixed(3));
  assert.equal(get(window, '[data-normal-length-sigma]').textContent, (Math.sqrt(2) / 2).toFixed(3));
  assert.match(get(window, '[data-normal-sigma-formula]').textContent, /√2 \/ 2\.00 ≈/);
  changeHash(window, 'normal-kl-chain-rule');
  assert.equal(get(window, '#chapter-select').value, 'normal-metric');
  assert.equal(get(window, '#normal-sqrt-map').open, false);
  changeHash(window, 'normal-sqrt-map');
  assert.equal(get(window, '#chapter-select').value, 'normal-sphere');
  assert.equal(get(window, '#normal-sqrt-map').open, true);
  changeHash(window, 'general-sqrt-map');
  assert.equal(get(window, '#general-course').hidden, false);
  assert.equal(get(window, '#chapter-select').value, 'general-sphere');
  assert.equal(get(window, '#general-sqrt-map').open, true);
}

test('relativity figure uses the boost and switches the event order', () =>
  runPage('relativity/special/index.html', window => {
    assert.equal(get(window, '#delta-x').textContent, '+2.50');
    assert.equal(get(window, '#delta-t').textContent, '−0.50');
    get(window, '#simultaneous-speed').click();
    assert.equal(get(window, '#delta-t').textContent, '0');
    assert.match(get(window, '#event-order').textContent, /同時/);
    setRange(window, get(window, '#speed'), 0);
    assert.equal(get(window, '#delta-t').textContent, '+1.25');
  }));

test('saddle section at 45 degrees has zero normal curvature and K = -1', () =>
  runPage('differential-geometry/surface-curvature/index.html', window => {
    get(window, '[data-shape="saddle"]').click();
    setRange(window, get(window, '#direction'), 45);
    assert.match(get(window, '#kn-work').textContent, /45°.*0\.000/);
    assert.equal(get(window, '#gauss').textContent, '1 × (-1) = -1');
  }));

test('the same component pair gives the three metrics at 45 degrees', () =>
  runPage('differential-geometry/three-fields/index.html', window => {
    setRange(window, get(window, '#angle'), 45);
    setRange(window, get(window, '#prob'), .2);
    assert.equal(get(window, '#e').textContent, '1.000');
    assert.equal(get(window, '#l').textContent, '0.000');
    assert.equal(get(window, '#f').textContent, (.5 / (.2 * .8) + .5 / (.5 * .5)).toFixed(3));
    assert.match(get(window, '#f-work').textContent, /0\.20.*0\.50/);
  }));

test('category geodesic figures show the second probability at the midpoint', () => {
  const { document } = pages.get('information-geometry/index.html').window;
  const cases = [
    ['dual-geodesics', [.20, .30, .50], [.78, .02, .20]],
    ['four-geodesics', [.10, .20, .30, .40], [.40, .20, .30, .10]],
  ];
  for (const [id, p, q] of cases) {
    const affinity = p.reduce((sum, value, i) => sum + Math.sqrt(value * q[i]), 0);
    const exponential = Math.sqrt(p[1] * q[1]) / affinity;
    const mixture = (p[1] + q[1]) / 2;
    const metric = (Math.sqrt(p[1]) + Math.sqrt(q[1])) ** 2 / (2 + 2 * affinity);
    const figure = document.querySelector('#' + id + ' figure.geometry-lab:has(svg[aria-label*="第2"])');
    assert.match(figure.querySelector('svg').getAttribute('aria-label'), /第2/);
    const values = [...figure.querySelectorAll('.ig-legend li')].map(item =>
      item.textContent.trim().match(/\d\.\d{3}$/)?.[0]);
    assert.deepEqual(values, [exponential, mixture, metric].map(value => value.toFixed(3)), id);
  }
});

function grade1Branch(path) {
  if (path === 'statistics/probability/index.html' || /^statistics\/grade-1\/(estimation|testing|methods)\/index\.html$/.test(path)) return 'theory';
  if (/^statistics\/grade-1\/(applied-common|humanities|social-science|science|medical)\/index\.html$/.test(path)) return 'applied';
  return null;
}

test('home lists only four fields and the sitemap; chapters have direct canonical parents', () => {
  const anchors = path => nodes(pages.get(path).window.document, 'a[href]');
  const target = a => relative(root, localPath(new URL(a.href)));
  const rootLinks = anchors('index.html');
  const utility = rootLinks.filter(a => a.classList.contains('map-link'));
  assert.deepEqual(utility.map(target), ['sitemap/index.html']);
  const home = rootLinks.filter(a => !utility.includes(a));
  assert.deepEqual(home.map(a => [a.textContent.trim(), target(a)]), [
    ['微分幾何学', 'differential-geometry/index.html'],
    ['相対性理論', 'relativity/index.html'],
    ['情報幾何学', 'information-geometry/index.html'],
    ['統計学', 'statistics/index.html'],
  ]);
  const fields = home.map(target);
  for (const [name, dom] of pages) {
    if (name === archive || ['index.html','sitemap/index.html'].includes(name) || fields.includes(name) ||
        dom.window.document.querySelector('[http-equiv=refresh]')) continue;
    const field = name.split('/')[0] + '/index.html';
    const branch = grade1Branch(name);
    const parent = branch ? 'statistics/grade-1/' + branch + '/index.html'
      : name.startsWith('statistics/pre-1/') ? 'statistics/grade-1/foundations/index.html'
      : name.startsWith('statistics/grade-1/') && name !== 'statistics/grade-1/index.html' ? 'statistics/grade-1/index.html' : field;
    assert.ok(fields.includes(field) && anchors(parent).some(a => target(a) === name), name);
  }
});

test('lesson snapshots have accessible labels and captions', () => {
  for (const {window} of pages.values()) {
    for (const item of window.document.querySelectorAll('figure.snapshot')) {
      assert.ok(item.querySelector('svg[role=img][aria-label]'));
      assert.ok(item.querySelector('figcaption')?.textContent.trim());
    }
  }
});

test('all distribution tabs render on demand and explain the plotted KL values', () =>
  runPage('information-geometry/index.html', window => {
    // Values for Gamma use log Γ from Python math.lgamma and ψ(2) = 1 − Euler's constant.
    const gamma = new Map([[-1, .11181460173974334], [0, 0], [.5, .021492500805538384], [1, .08016469138431165]]);
    function category(p, t) {
      const predicted = [...p];
      predicted[0] += .1*t;
      predicted[p.length-1] -= .1*t;
      return p.reduce((sum, weight, i) => sum + weight*Math.log(weight/predicted[i]), 0);
    }
    const examples = [
      ['binomial', 'kl-direction', t => 4*category([.4,.6], t), 1/6],
      ['simplex', 'fisher-geodesic', t => category([.2,.3,.5], t), .07],
      ['four', 'four-sphere', t => category([.2,.3,.1,.4], t), .075],
      ['poisson', 'poisson-sphere', t => 2*Math.log(2/(2+.4*t))+.4*t, .08],
      ['normal', 'normal-sphere', t => Math.log(1+.2*t)+(1+(.3*t)**2)/(2*(1+.2*t)**2)-.5, .17],
      ['gamma', 'gamma-sphere', t => gamma.get(t), .04*(Math.PI**2/6+3)]
    ];
    for (const [tab, hash, loss, metric] of examples) {
      changeHash(window, hash);
      const panel = get(window, '#' + tab + '-course');
      assert.equal(panel.hidden, false);
      assert.ok(panel.querySelector('.katex'));
      const input = panel.querySelector('#shift-' + tab);
      const work = input.closest('figure').querySelector('.substitution');
      for (const t of [.5, -1, 0, 1]) {
        setRange(window, input, t);
        const lines = work.textContent.split('\n');
        assert.ok(lines[0].includes(t.toFixed(2)), tab);
        assert.equal(lines.at(-2), '≈ ' + loss(t).toFixed(6) + ' nat', tab + ' at ' + t);
        assert.ok(lines.at(-1).endsWith((metric*t*t/2).toFixed(6) + ' nat'), tab);
      }
    }
    changeHash(window, 'distance-symmetry');
    assert.equal(get(window, '#chapter-select').value, 'general-sphere');
    assert.ok(get(window, '#general-sphere .katex'));
    assert.equal(window.document.querySelectorAll('.math-error').length, 0);
  }));

test('the robot position, velocity and substitution change together, including straight motion', () =>
  runPage('differential-geometry/lie-groups/index.html', window => {
    const work = get(window, '[data-twist-work]');
    const x = Math.sin(1.2)/.8, y = (1-Math.cos(1.2))/.8;
    assert.equal(get(window,'[data-world-pos]').textContent, '(' + x.toFixed(2) + ', ' + y.toFixed(2) + ')');
    assert.ok(work.textContent.includes(x.toFixed(2)));
    setRange(window, get(window, '#twist-heading'), 90);
    setRange(window, get(window, '#twist-omega'), 0);
    assert.equal(get(window,'[data-world-pos]').textContent, '(0.00, 1.50)');
    assert.match(work.textContent, /vt sin θ₀.*1\.50/);
    assert.doesNotMatch(work.textContent, /v\/ω/);
    assert.equal(get(window,'[data-world-speed]').textContent, '(0.00, 1.00)');
  }));

test('the circle and sphere decompose the derivative into the displayed components', () =>
  runPage('differential-geometry/covariant-derivative/index.html', window => {
    assert.match(get(window, '#circle-work').textContent, /f′T = 0 cos/);
    setRange(window, get(window, '#theta'), 0);
    setRange(window, get(window, '#a'), .4);
    assert.match(get(window, '#circle-work').textContent, /通常の微分.*\(-1\.000, 0\.400\)/);
    changeHash(window, 'sphere');
    const work = get(window, '[data-sphere-work]');
    assert.match(work.textContent, /0\.707\) B/);
    setRange(window, get(window, '[data-input="latitude"]'), 30);
    assert.match(work.textContent, /0\.500\) B/);
    assert.match(work.textContent, /−f cos φ N ≈ \(-0\.866\)/);
  }));

test('the ten geometry figures show the calculation beside each reading', () =>
  runPage('differential-geometry/general-relativity/index.html', window => {
    const figures = window.document.querySelectorAll('[data-gr-lab]');
    assert.equal(figures.length, 10);
    for (const figure of figures) {
      const input = figure.querySelector('input');
      for (const value of [input.value, input.min, input.max]) {
        setRange(window, input, value);
        const steps = [...figure.querySelectorAll('dt small')];
        assert.equal(steps.length, figure.querySelectorAll('dd').length);
        assert.ok(steps.some(item => item.textContent.includes(input.value)), figure.dataset.grLab);
        assert.ok(steps.every(item => !item.textContent.includes('undefined')));
      }
    }
    setRange(window, get(window, '#slider-ricci'), 2);
    const scalar = get(window, '[data-gr-lab=ricci] dd:last-child');
    assert.equal(scalar.textContent, (2 / (2**2)).toFixed(3));
  }));

test('statistics: binomial bar, CDF jump and worked substitution move together', () =>
  runPage('statistics/probability/index.html', window => {
    // Enumerate the 256 actual sequences, not the recurrence used by the plot.
    const probability = (p, k) => {
      let equal = 0, below = 0;
      for (let row = 0; row < 256; row++) {
        let heads = 0, weight = 1;
        for (let bit = 0; bit < 8; bit++) {
          if (row & (1 << bit)) { heads++; weight *= p; }
          else weight *= 1-p;
        }
        if (heads === k) equal += weight;
        if (heads <= k) below += weight;
      }
      return {equal, below};
    };
    assert.equal(get(window, '#mass-value').value, 'P(X = 3) ≈ 0.2188');
    assert.equal(get(window, '#step-value').value, 'P(X ≤ 3) ≈ 0.3633');
    for (const [p, k] of [[.5,3], [.1,0], [.9,8], [.25,2], [.1,8], [.9,0]]) {
      setRange(window, get(window, '#coin-p'), p);
      setRange(window, get(window, '#coin-k'), k);
      const {equal, below} = probability(p,k);
      const bars = window.document.querySelectorAll('#mass rect');
      assert.equal(bars.length, 9);
      assert.equal(bars[k].getAttribute('class'), 'current');
      const mark = get(window, '#step .point');
      const jump = get(window, '#step line.current');
      assert.ok(Math.abs(Number(bars[k].getAttribute('height'))/118 - equal) < 1e-12);
      assert.ok(Math.abs((130 - Number(mark.getAttribute('cy')))/118 - below) < 1e-12);
      assert.ok(Math.abs((jump.getAttribute('y1')-jump.getAttribute('y2'))/118 - equal) < 1e-12);
      const terms = get(window, '#coin-work');
      assert.ok(terms.textContent.includes('P(X = '+k+')'));
      assert.ok(terms.textContent.includes(p.toFixed(2)));
      assert.equal(get(window, '#coin-k').getAttribute('aria-valuetext'), k + '回');
      assert.equal(get(window, '#coin-work sup').textContent, String(k));
      assert.equal(get(window, '#coin-work sup:last-child').textContent, String(8-k));
    }
    assert.match(get(window, '#mass-value').value, /1\.00e-8$/);
  }));

test('statistics: exponential density, area endpoint and CDF share the same time', () =>
  runPage('statistics/probability/index.html', window => {
    assert.equal(get(window, '#density-value').value, 'f(1.0) ≈ 0.3679');
    assert.equal(get(window, '#cdf-value').value, 'F(1.0) ≈ 0.6321');
    for (const [rate, time] of [[.25,4], [2,0], [2,4], [.75,2.3]]) {
      setRange(window, get(window, '#rate'), rate);
      setRange(window, get(window, '#time'), time);
      const survival = Math.exp(-rate*time);
      assert.ok(get(window, '#density-value').value.endsWith((rate*survival).toFixed(4)));
      assert.ok(get(window, '#cdf-value').value.endsWith((1-survival).toFixed(4)));
      const density = get(window, '#density .point');
      const cdf = get(window, '#cdf .point');
      assert.equal(density.getAttribute('cx'), cdf.getAttribute('cx'));
      assert.ok(get(window, '#density .area').getAttribute('d').endsWith(
        'L'+density.getAttribute('cx')+' '+density.getAttribute('cy')+'V130H34Z'));
      assert.ok(Math.abs((130 - cdf.getAttribute('cy'))/118 - (1-survival)) < 1e-12);
      assert.ok(get(window, '#wait-work').textContent.includes(rate.toFixed(2)+' × '+time.toFixed(1)));
    }
  }));

test('statistics: chapter links expose derivations, distribution entries and exercise solutions', () =>
  runPage('statistics/probability/index.html', window => {
    const picker = get(window, '#chapter-select');
    for (const option of picker.options) {
      if (option.value) assert.ok(window.document.getElementById(option.value), option.value);
    }
    for (const [hash, chapter] of [['gamma','moments'], ['geometric','moments'],
      ['fisher-f','guide'], ['answer-2','problems']]) {
      changeHash(window, hash);
      assert.ok(get(window, '#'+hash).open);
      assert.equal(picker.value, chapter);
    }
    assert.equal(window.document.querySelectorAll('#guide > details[id]').length, 21);
    assert.equal(window.document.querySelectorAll('#problems > details[id]').length, 3);
    assert.equal(window.document.querySelectorAll('.math-error').length, 0);
  }));

test('Grade 1 foundations reach six supplementary chapters and map all 39 groundwork rows', () => {
  const {document} = pages.get('statistics/grade-1/foundations/index.html').window;
  const cards = [...document.querySelectorAll('[data-course]')];
  assert.deepEqual(cards.map(a => a.dataset.course),
    ['probability','inference','regression','multivariate','survey','computation']);
  for (const card of cards) {
    const path = relative(root, localPath(new URL(card.href)));
    const lesson = pages.get(path).window.document;
    const anchors = [...lesson.querySelectorAll('section[id]')];
    const values = [...lesson.querySelectorAll('#chapter-select option')].map(o=>o.value).filter(Boolean);
    assert.deepEqual(values, anchors.map(s=>s.id), path);
    assert.ok(anchors.length >= 4, path);
    assert.ok(lesson.querySelectorAll('[data-tex]').length >= 12, path);
    assert.ok(lesson.querySelector('a[href="../../grade-1/foundations/#coverage"]'));
  }
  const syllabus = [...document.querySelectorAll('[data-syllabus]')];
  const officialRows = [
    'events','distributions','moments','transformation','limits','discrete','continuous','sampling-distributions',
    'statistics','estimating-methods','estimating-properties','estimating-asymptotics','intervals','testing',
    'test-derivations','normal-tests','other-tests','nonparametric','multiple-regression','regression-diagnostics',
    'qualitative-regression','other-regression','design','survey','contingency','loglinear','missing','model-selection',
    'markov','processes','pca','discrimination','clustering','factor','other-multivariate','time-series','bayes','simulation','causal'
  ];
  assert.deepEqual(syllabus.map(item=>item.dataset.syllabus), officialRows);
  for (const row of syllabus) {
    for (const a of row.querySelectorAll('a[href]')) {
      const url = new URL(a.href);
      assert.ok(url.hash && targetExists(relative(root, localPath(url)), url.hash.slice(1)), a.href);
    }
  }
  assert.ok(document.querySelector('a[href*="grade1semi_hani_20270101.pdf"]'));
});

test('old statistics section URLs keep their anchor but course links stay on the hub', () => {
  const script = readFileSync(join(root,'statistics/legacy-probability.js'),'utf8');
  const { document } = pages.get('statistics/probability/index.html').window;
  const preexisting = [...document.querySelectorAll('[id]')].filter(el=>!el.closest('.textbook-viz, .ch1-intro'));
  for (const id of preexisting.map(el=>el.id)) {
    for (const path of ['statistics/','statistics/index.html']) {
      const location = new URL(path+'?q=review#'+id, base);
      const calls = [];
      location.replace = (...args) => calls.push(args);
      vm.runInNewContext(script,{ URL, location, window:{addEventListener(){}} });
      const target = new URL('statistics/probability/?q=review#'+id,base);
      assert.deepEqual(calls, [[target.href]], id);
    }
  }
  const newHashes = [...document.querySelectorAll('.textbook-viz[id], .textbook-viz [id], .ch1-intro [id]')].map(el=>'#'+el.id);
  for (const suffix of ['', '#coverage', '#pre-1', '#grade-1', ...newHashes]) {
    const location = new URL('statistics/'+suffix,base);
    location.replace = () => { throw new Error('hub redirected: '+suffix); };
    vm.runInNewContext(script,{ URL, location, window:{addEventListener(){}} });
  }
});

test('each chapter has one return path to its field and no competing cross-topic header links', () => {
  for (const [path, dom] of pages) {
    if (path === 'index.html' || path === archive ||
        dom.window.document.querySelector('meta[http-equiv="refresh"]')) continue;
    const document = dom.window.document;
    const crumb = document.querySelector('main > .course-crumb');
    const field = path.split('/')[0] + '/index.html';
    assert.ok(crumb, path);
    const up = [...crumb.querySelectorAll('a')].map(a => new URL(a.href));
    const grade1 = path === 'statistics/probability/index.html' ||
      /^statistics\/grade-1\/[^/]+\/index\.html$/.test(path);
    const pre1 = path.startsWith('statistics/pre-1/');
    const parentPath = path === field ? ['index.html'] :
      ['index.html', field, ...((grade1 || pre1) ? ['statistics/grade-1/index.html'] : []),
        ...(pre1 ? ['statistics/grade-1/foundations/index.html'] : []),
        ...(grade1Branch(path) ? ['statistics/grade-1/' + grade1Branch(path) + '/index.html'] : [])];
    assert.deepEqual(up.map(url => relative(root, localPath(url))), parentPath, path);
    if (pre1) {
      assert.equal(document.querySelectorAll('.course-intro .short-route').length, 0, path);
      assert.equal(document.querySelectorAll('#chapter-select').length, 1, path);
    }
  }
});
