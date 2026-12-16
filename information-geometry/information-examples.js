(() => {
  const blue = 'var(--blue)';
  const gold = 'var(--gold)';
  const ink = 'var(--ink)';
  const muted = 'var(--muted)';
  const violet = '#bf9af2';

  function mark(svg, name, attributes, label) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (label !== undefined) element.textContent = label;
    svg.appendChild(element);
  }

  function drawLine(svg, points, stroke, width = 1, dash = '') {
    mark(svg, 'polyline', {
      points: points.map(point => point.join(',')).join(' '),
      fill: 'none', stroke, 'stroke-width': width, 'stroke-dasharray': dash
    });
  }

  function point(svg, [x, y], color, label, dx, dy, square = false) {
    if (square) mark(svg, 'rect', {x: x - 4.5, y: y - 4.5, width: 9, height: 9, fill: color});
    else mark(svg, 'circle', {cx: x, cy: y, r: 4.5, fill: color});
    if (label) mark(svg, 'text', {x: x + dx, y: y + dy}, label);
  }

  function bindSliders(host, render) {
    const sliders = [...host.querySelectorAll('input[type="range"]')];
    const outputs = [...host.querySelectorAll('output')];
    function refresh() {
      const values = sliders.map(slider => slider.valueAsNumber);
      values.forEach((value, i) => { outputs[i].value = value.toFixed(sliders[i].step === '0.005' ? 3 : 2); });
      render(...values);
    }
    sliders.forEach(slider => slider.addEventListener('input', refresh));
    refresh();
  }

  const pathsLab = document.getElementById('normal-paths');
  const pathsSvg = pathsLab.querySelector('[data-paths]');
  const pathsReadout = pathsLab.querySelector('[data-path-readout]');
  const geodesics = [
    { name: '指数接続', sigma: () => 1, color: blue, dash: '' },
    { name: '混合接続', sigma: mu => Math.sqrt(2 - mu * mu), color: gold, dash: '7 4' },
    { name: 'フィッシャー計量', sigma: mu => Math.sqrt(1.5 - mu * mu / 2), color: violet, dash: '2 4' }
  ];
  const normalPosition = (mu, sigma) => [173 + 115 * mu, 152 - 265 * (sigma - 1)];

  bindSliders(pathsLab.closest('section'), mean => {
    pathsSvg.replaceChildren();
    const at = normalPosition;
    drawLine(pathsSvg, [[40, 175], [322, 175]], muted);
    drawLine(pathsSvg, [[40, 175], [40, 21]], muted);
    mark(pathsSvg, 'text', {x: 329, y: 182}, 'μ');
    mark(pathsSvg, 'text', {x: 19, y: 23}, 'σ');
    for (const mu of [-1, 0, 1]) {
      const [x] = at(mu, 1);
      drawLine(pathsSvg, [[x, 175], [x, 179]], muted);
      mark(pathsSvg, 'text', {x, y: 198, 'text-anchor': 'middle'}, mu);
    }
    for (const sigma of [1, 1.2, 1.4]) {
      const [, y] = at(0, sigma);
      drawLine(pathsSvg, [[36, y], [40, y]], muted);
      mark(pathsSvg, 'text', {x: 32, y: y + 4, 'text-anchor': 'end'}, sigma);
    }
    drawLine(pathsSvg, [at(mean, .92), at(mean, 1.46)], muted, 1, '4 4');
    for (const {sigma, color, dash} of geodesics) {
      const points = Array.from({length: 101}, (_, i) => {
        const mu = -1 + i / 50;
        return at(mu, sigma(mu));
      });
      drawLine(pathsSvg, points, color, 2.7, dash);
      point(pathsSvg, at(mean, sigma(mean)), color);
    }
    point(pathsSvg, at(-1,1), ink, 'P', -6, 16);
    point(pathsSvg, at(1,1), ink, 'Q', -4, 16);
    const mu2 = '(' + mean.toFixed(2) + ')²';
    pathsReadout.textContent = [
      '指数接続　σ = 1',
      'フィッシャー計量　σ = √(1.5 − ' + mu2 + '/2) ≈ ' + geodesics[2].sigma(mean).toFixed(3),
      '混合接続　σ = √(2 − ' + mu2 + ') ≈ ' + geodesics[1].sigma(mean).toFixed(3),
      '隣り合う分散の差はどちらも (1 − ' + mu2 + ')/2 = ' + ((1-mean*mean)/2).toFixed(5)
    ].join('\n');
  });

  const lab = document.getElementById('projection-lab');
  const svg = lab.querySelector('[data-projection]');
  const readout = lab.querySelector('[data-projection-points]');
  const target = [.20, .30, .50];
  const coordinates = ([p1, p2]) => [66 + 187 * p1, 191 - 166 * p2];
  const kl = (first, second) => first.reduce((sum, p, i) => sum + p * Math.log(p / second[i]), 0);
  const tuple = probabilities => '(' + probabilities.map(value => value.toFixed(5)).join(', ') + ')';

  const share = document.getElementById('projection-candidate');
  lab.querySelector('[data-match-optimum]')?.addEventListener('click', () => {
    if (!share) return;
    share.value = '0.375';
    share.dispatchEvent(new Event('input', {bubbles: true}));
  });

  bindSliders(lab.closest('section'), (r, a2Share) => {
    const remaining = 1 - r;
    const candidate = [r, remaining * a2Share, remaining * (1 - a2Share)];
    const optimum = [r, remaining * .375, remaining * .625];
    svg.replaceChildren();
    drawLine(svg, [[0, 0], [1, 0], [0, 1], [0, 0]].map(coordinates), muted);
    mark(svg, 'text', {x: 253, y: 218}, 'P(A₁)');
    mark(svg, 'text', {x: 14, y: 25}, 'P(A₂)');
    drawLine(svg, [[r,0], [r,remaining]].map(coordinates), muted, 2, '5 4');
    // Draw nested shapes so the minimum remains legible even when Q = Q* = P.
    const [x, y] = coordinates(candidate);
    const [u, v] = coordinates(optimum);
    const [tx, ty] = coordinates(target);
    point(svg, [u, v], blue, 'Q*', 10, 15, true);
    mark(svg, 'circle', {cx:tx, cy:ty, r:3.4, fill:ink});
    mark(svg, 'text', {x:tx-25, y:ty-10}, 'P');
    mark(svg, 'circle', {cx:x, cy:y, r:7.5, fill:'none', stroke:gold, 'stroke-width':2.5});
    mark(svg, 'text', {x:x+10, y:y-8}, 'Q');

    const minimum = kl(optimum, target);
    const move = kl(candidate, optimum);
    const values = {full: kl(candidate, target), move, minimum, sum: move + minimum};
    for (const [key, value] of Object.entries(values)) {
      lab.querySelector('[data-kl="' + key + '"]').textContent = Math.max(0, value).toFixed(6);
    }
    const h = remaining.toFixed(2), a = a2Share.toFixed(3), b = (1-a2Share).toFixed(3);
    const fixed = r.toFixed(2);
    readout.textContent = [
      'q = (1 − ' + fixed + ') × ' + a + ' = ' + candidate[1].toFixed(5),
      '候補 Q ' + tuple(candidate),
      '最小点 Q* ' + tuple(optimum),
      a2Share === .375 ? (r === .20 ? 'Q = Q* = P。損失はゼロです。' :
        'Q = Q*。配分による上乗せだけが消えました。') :
        (r === .20 ? 'Q* = P。配分を直せば損失はすべて消えます。' : '残りを 3 : 5 に分けると、候補の輪が最小点に重なります。')
    ].join('\n');
    const work = lab.querySelector('[data-projection-work]');
    if (work) work.textContent = [
      '制約で決まる最小値（nat）',
      fixed + ' log(' + fixed + '/0.20) + ' + h + ' log(' + h + '/0.80) ≈ ' + Math.max(0, minimum).toFixed(6),
      '配分による上乗せ（nat）',
      h + ' × [' + a + ' log(' + a + '/0.375) + ' + b + ' log(' + b + '/0.625)] ≈ ' + Math.max(0, move).toFixed(6)
    ].join('\n');
  });
})();
