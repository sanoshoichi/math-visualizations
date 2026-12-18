(() => {
  'use strict';
  function init() {
    const host = document.getElementById('viz-cr-projection-figure');
    if (!host) return;
    const get = id => document.getElementById(id);
    const input = get('cr-n');
    const attr = (id, values) => {
      for (const [key, value] of Object.entries(values)) get(id).setAttribute(key, value);
    };
    function update() {
      const n = Number(input.value);
      const total = .25, floor = total / n, extra = total - floor;
      const reading = value => { const rounded = Number(value.toPrecision(5)); return (rounded === value ? " = " : " ≈ ") + rounded; };
      const x = 42 + 300 * Math.sqrt(floor);
      const y = 195 - 300 * Math.sqrt(extra);
      get('cr-n-out').value = n;
      attr('cr-mean', {x2: x});
      attr('cr-one', {x2: x, y2: y, visibility: n === 1 ? 'hidden' : 'visible'});
      attr('cr-res', {x1:x, x2:x, y2:y, visibility: n === 1 ? 'hidden' : 'visible'});
      attr('cr-right', {d: `M${x-10} 195V185H${x}`, visibility: n === 1 ? 'hidden' : 'visible'});
      attr('cr-shadow', {cx:x});
      attr('cr-tip', {cx:x, cy:y, visibility:n===1?'hidden':'visible'});
      attr('cr-mean-label', {x});
      attr('cr-tip-label', {x:x+8, y:y-8});
      get('cr-tip-label').textContent = n === 1 ? 'X₁ − p = 標本平均の誤差' : 'X₁ − p';
      if(n===1) attr('cr-tip-label',{x:300,y:177,'text-anchor':'end'});
      else attr('cr-tip-label',{'text-anchor':'start'});
      get('cr-floor').value = `0.25/${n}${reading(floor)}`;
      get('cr-extra').value = `0.25(1−1/${n})${reading(extra)}`;
    }
    input.addEventListener('input', update);
    update();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
