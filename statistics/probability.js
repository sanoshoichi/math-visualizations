// Fixed axes for both labs: the reader can compare different settings without rescaling.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const left = 34, right = 326, top = 12, bottom = 130;
  const y = (value, max = 1) => bottom - (bottom - top) * value / max;
  const line = (a, b, c, d, cls) =>
    '<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" class="'+cls+'"/>';
  const label = (x, y, value, anchor = 'middle', cls = '') =>
    '<text x="'+x+'" y="'+y+'" class="'+cls+'" text-anchor="'+anchor+'">'+value+'</text>';
  const point = (x, y) => '<circle cx="'+x+'" cy="'+y+'" class="point" r="4.7"/>';
  const curve = d => '<path class="curve" d="'+d+'"/>';
  function readout(id, value) {
    document.querySelector('[data-reading="'+id+'"]').textContent = value;
    byId(id).setAttribute('aria-valuetext', value);
  }
  function axes(max, x, ticks, selected) {
    let svg = line(left, top, left, bottom, 'axis');
    for (const value of [0, max/2, max]) {
      svg += line(left, y(value,max), right, y(value,max), value ? 'grid' : 'axis');
      svg += label(left - 5, y(value,max) + 4, value, 'end');
    }
    for (let i = 0; i <= ticks; i++) {
      svg += label(x(i), 150, i, 'middle', i === selected ? 'selected' : '');
    }
    return svg;
  }

  // 0.0000 or 1.0000 would hide small nonzero tail probabilities.
  function fmt(z) {
    if (z > 0 && z < 0.00005) return z.toExponential(2);
    if (z < 1 && z > 0.99995) return '1 − ' + (1-z).toExponential(2);
    return z.toFixed(4);
  }
  function coin() {
    const n = 8, p = Number(byId('coin-p').value), k = Number(byId('coin-k').value);
    const prob = p.toFixed(2), q = (1-p).toFixed(2);
    readout('coin-p', prob);
    readout('coin-k', k + '回');
    const width = (right-left)/(n+1), x = j => left+width*(j+.5);
    let mass = axes(.5, x, n, k), steps = axes(1, x, n, k);
    let sum = 0, choose = 1, previous = 0, exact, cumulative, coefficient;
    steps += curve('M'+left+' '+bottom+'H'+x(0));
    for (let j = 0; j <= n; j++) {
      if (j) choose = choose * (n-j+1) / j;
      const value = choose * p**j * (1-p)**(n-j);
      if (j === k) {
        previous = sum;
        exact = value;
        coefficient = choose;
      }
      sum = j === n ? 1 : sum + value;
      if (j === k) cumulative = sum;
      const cls = j < k ? 'mass' : j === k ? 'current' : 'later';
      const height = bottom-y(value,.5);
      mass += '<rect class="'+cls+'" x="'+(x(j)-10)+'" y="'+y(value,.5)+'" width="20" height="'+height+'"/>';
      steps += curve('M'+x(j)+' '+y(sum)+'H'+(j === n ? right : x(j+1)));
      steps += '<circle cx="'+x(j)+'" cy="'+y(sum)+'" r="2.6" fill="var(--blue)"/>';
    }
    steps += line(x(k), bottom, x(k), y(cumulative), 'guide');
    steps += line(x(k), y(previous), x(k), y(cumulative), 'current') + point(x(k), y(cumulative));
    byId('mass').innerHTML = mass;
    byId('step').innerHTML = steps;
    byId('mass-value').value = 'P(X = '+k+') ≈ '+fmt(exact);
    byId('step-value').value = 'P(X ≤ '+k+') ≈ '+fmt(cumulative);
    byId('mass').setAttribute('aria-label', '表の回数ごとの確率。'+k+'回の棒の高さは約'+fmt(exact));
    byId('step').setAttribute('aria-label', '累積分布関数。'+k+'回までの合計は約'+fmt(cumulative));
    byId('coin-work').innerHTML =
      '<p>P(X = '+k+') = '+coefficient+' × '+prob+'<sup>'+k+'</sup> × '+q+'<sup>'+(n-k)+'</sup> ≈ '+fmt(exact)+'</p>'+
      '<p>F('+k+') = F('+(k-1)+') + P(X = '+k+')<br>≈ '+fmt(previous)+' + '+fmt(exact)+' ≈ '+fmt(cumulative)+'</p>';
  }

  function wait() {
    const rate = Number(byId('rate').value), time = Number(byId('time').value);
    const r = rate.toFixed(2), t = time.toFixed(1);
    readout('rate', r+'件/分');
    readout('time', t+'分');
    const x = u => left + (right-left)*u/4;
    const density = u => rate * Math.exp(-rate*u);
    const cdf = u => -Math.expm1(-rate*u);
    const path = (f, max, end) => Array.from({ length: 161 }, (_, i) => {
      const u = i * end/160;
      return (i ? 'L' : 'M')+x(u)+' '+y(f(u),max);
    }).join(' ');
    const area = path(density, 2, time)+'V'+bottom+'H'+left+'Z';
    const mark = h => line(x(time), bottom, x(time), h, 'guide')+point(x(time), h);
    byId('density').innerHTML = axes(2,x,4,time)+'<path class="area" d="'+area+'"/>'+
      curve(path(density,2,4))+mark(y(density(time),2));
    byId('cdf').innerHTML = axes(1,x,4,time)+curve(path(cdf,1,4))+mark(y(cdf(time)));
    byId('density-value').value = 'f('+t+') ≈ '+fmt(density(time));
    byId('cdf-value').value = 'F('+t+') ≈ '+fmt(cdf(time));
    byId('density').setAttribute('aria-label', t+'分の密度は約'+fmt(density(time))+'毎分');
    byId('cdf').setAttribute('aria-label', t+'分までの確率は約'+fmt(cdf(time)));
    const power = 'e<sup>−'+r+' × '+t+'</sup>';
    byId('wait-work').innerHTML =
      '<p>f('+t+') = '+r+' × '+power+' ≈ '+fmt(density(time))+'（1/分）</p>'+
      '<p>F('+t+') = 1 − '+power+' ≈ '+fmt(cdf(time))+'</p>';
  }

  for (const id of ['coin-p', 'coin-k']) byId(id).addEventListener('input', coin);
  for (const id of ['rate', 'time']) byId(id).addEventListener('input', wait);
  coin();
  wait();

  // A fragment should expose the solution/derivation, even on direct entry.
  function reveal() {
    const target = byId(location.hash.slice(1));
    if (!target) return;
    for (let node = target; node; node = node.parentElement) {
      if (node.tagName === 'DETAILS') node.open = true;
    }
    const chapter = target.closest('section');
    if (chapter) byId('chapter-select').value = chapter.id;
  }
  window.addEventListener('hashchange', reveal);
  reveal();
})();
