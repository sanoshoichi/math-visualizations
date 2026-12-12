/* Both curves are sampled on the same uniformly spaced parameter grid. */
for (const figure of document.querySelectorAll('[data-kl-compare]')) {
  const values = JSON.parse(figure.dataset.values);
  const metric = Number(figure.dataset.g);
  const slider = figure.querySelector('input');
  const [exact, quadratic] = figure.querySelectorAll('polyline');
  const cursor = figure.querySelector('[data-cursor]');
  const dot = figure.querySelector('[data-kl-dot]');
  const square = figure.querySelector('[data-quad-dot]');
  const output = figure.querySelector('output');
  const reading = figure.querySelector('[data-kl-reading]');
  const binomialQ = figure.querySelector('[data-kl-binomial-q]');
  const exactValue = figure.querySelector('[data-kl-exact]');
  const quadraticValue = figure.querySelector('[data-kl-quadratic]');
  const work = document.createElement('output');
  work.className = 'substitution';
  work.htmlFor.add(slider.id);
  figure.append(work);
  function substitution(t) {
    const x = '(' + t.toFixed(2) + ')';
    const num = value => value.toFixed(3);
    const a = num(.2 + .1*t);
    const r = num(1 + .2*t);
    switch (slider.id) {
      case 'shift-binomial': {
        const q = num(.4 + .1*t);
        return ['q = 0.4 + 0.1 × ' + x + ' = ' + q,
          'L(t) = 1.6 log(0.4/' + q + ') + 2.4 log(0.6/' + num(1-.4-.1*t) + ')'];
      }
      case 'shift-simplex':
      case 'shift-four': {
        const last = slider.id === 'shift-four' ? .4 : .5;
        const b = num(last - .1*t);
        return ['第1確率 = 0.2 + 0.1 × ' + x + ' = ' + a,
          '最後の確率 = ' + last + ' − 0.1 × ' + x + ' = ' + b,
          'L(t) = 0.2 log(0.2/' + a + ') + ' + last + ' log(' + last + '/' + b + ')'];
      }
      case 'shift-poisson':
        return ['κ = 2 + 0.4 × ' + x + ' = ' + num(2+.4*t),
          'L(t) = 0.4 × ' + x + ' + 2 log(2/' + num(2+.4*t) + ')'];
      case 'shift-normal':
        return ['m = 0.3 × ' + x + ' = ' + num(.3*t) + '、r = 1 + 0.2 × ' + x + ' = ' + r,
          'L(t) = log(' + r + ') + [1 + (' + num(.3*t) + ')²] / (2 × ' + r + '²) − 1/2'];
      case 'shift-gamma': {
        const h = num(2+.2*t);
        return ['h = 2 + 0.2 × ' + x + ' = ' + h + '、r = 1 + 0.2 × ' + x + ' = ' + r,
          'L(t) = (2 − ' + h + ') ψ(2) + log Γ(' + h + ') − log Γ(2)',
          ' + ' + h + ' log(' + r + ') + 2(1/' + r + ' − 1)'];
      }
    }
  }
  function show() {
    const t = slider.valueAsNumber;
    const i = Math.round((t + 1) * (values.length - 1) / 2);
    const p = exact.points.getItem(i);
    const q = quadratic.points.getItem(i);
    cursor.setAttribute('x1', p.x);
    cursor.setAttribute('x2', p.x);
    dot.setAttribute('cx', p.x);
    dot.setAttribute('cy', p.y);
    square.setAttribute('x', q.x - 3.2);
    square.setAttribute('y', q.y - 3.2);
    output.value = t.toFixed(2);
    const exactText = values[i].toFixed(6);
    const quadraticText = (metric * t * t / 2).toFixed(6);
    work.textContent = [...substitution(t), '≈ ' + exactText + ' nat',
      '二次近似 ½ L″(0) t² ≈ ½ × ' + metric.toFixed(8) +
      ' × (' + t.toFixed(2) + ')² ≈ ' + quadraticText + ' nat'].join('\n');
    if (binomialQ) {
      binomialQ.textContent = (0.4 + 0.1 * t).toFixed(3);
      exactValue.textContent = exactText;
      quadraticValue.textContent = quadraticText;
    } else {
      reading.textContent = '厳密値 ' + exactText + ' ／ 二次近似 ' + quadraticText + ' nat';
    }
  }
  slider.addEventListener('input', show);
  show();
}
