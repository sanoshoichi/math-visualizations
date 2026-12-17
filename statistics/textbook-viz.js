(() => {
  'use strict';

  function initSufficiency(fig) {
    const input=fig.querySelector('input');
    const graphic=fig.querySelector('svg');
    const keep=fig.querySelector('[data-viz-keep]');
    const oneText=fig.querySelector('[data-viz-one]');
    const twoText=fig.querySelector('[data-viz-two]');
    const oneBar=fig.querySelector('[data-viz-bar="max-one"]');
    const twoBar=fig.querySelector('[data-viz-bar="max-two"]');
    const update=()=>{
      const p=Number(input.value)/100;
      const shown=p.toFixed(2);
      const q=1-p;
      const den=1-q**3;
      const one=p*q*q/den;
      const two=p*p*q/den;
      oneBar.setAttribute('width',String(237*3*one));
      twoBar.setAttribute('width',String(237*3*two));
      input.setAttribute('aria-valuetext','表の確率 '+shown);
      graphic.setAttribute('aria-label','横軸は並びの条件付き確率。pが'+shown+
        '。表が1回なら上の3通りとも3分の1。最大値が1なら100は約'+one.toFixed(3)+'、110は約'+two.toFixed(3)+'。');
      keep.textContent='p＝'+shown+'：K＝1での確率はどの並びも1/3';
      oneText.textContent='100 | M＝1：'+shown+' × (1 − '+shown+')² ÷ [1 − (1 − '+shown+')³] ≈ '+one.toFixed(3);
      twoText.textContent='110 | M＝1：'+shown+'² × (1 − '+shown+') ÷ [1 − (1 − '+shown+')³] ≈ '+two.toFixed(3);
    };
    update();
    input.addEventListener('input',update);
    fig.querySelector('[data-viz-control]').hidden=false;
  }

  function initTesting(fig) {
    const input=fig.querySelector('input');
    const graphic=fig.querySelector('svg');
    const title=fig.querySelector('[data-test-title]');
    const label=fig.querySelector('[data-test-power-label]');
    const result=fig.querySelector('[data-test-power]');
    const bars=[...fig.querySelectorAll('[data-test-bar]')];
    const choose=[1,5,10,10,5,1];
    const update=()=>{
      const p=Number(input.value)/100;
      const shown=p.toFixed(2);
      const power=p**5;
      const ymax=0.8, baseline=262, yheight=85;
      bars.forEach((bar,k)=>{
        const probability=choose[k]*p**k*(1-p)**(5-k);
        const h=yheight*probability/ymax;
        bar.setAttribute('height',String(h));
        bar.setAttribute('y',String(baseline-h));
        bar.dataset.probability=String(probability);
      });
      input.setAttribute('aria-valuetext','表の確率 '+shown);
      title.textContent='候補：p＝'+shown;
      label.textContent=power.toFixed(3);
      label.setAttribute('y',String(baseline-yheight*power/ymax-10));
      result.textContent='p＝'+shown+(p===0.5?' での棄却確率：':' での検出力：')+shown+'⁵ ≈ '+power.toFixed(5);
      graphic.setAttribute('aria-label','公平なコインとpが'+shown+
        'のコインを5回投げたときの表の回数。右端の確率は上0.03125、下'+power.toFixed(5)+'。');
    };
    update();
    input.addEventListener('input',update);
    fig.querySelector('[data-viz-control]').hidden=false;
  }

  function initDiagnostic(fig) {
    const input=fig.querySelector('input');
    const chart=fig.querySelector('svg');
    const barTruth=fig.querySelector('[data-diagnostic-truth]');
    const barNot=fig.querySelector('[data-diagnostic-not]');
    const tpBar=fig.querySelector('[data-diagnostic-tp]');
    const fpBar=fig.querySelector('[data-diagnostic-fp]');
    const popLabel=fig.querySelector('[data-diagnostic-pop-label]');
    const posLabel=fig.querySelector('[data-diagnostic-positive-label]');
    const rateLabel=fig.querySelector('[data-diagnostic-rate]');
    const output=fig.querySelector('[data-diagnostic-result]');
    const w=261, left=55;
    const stack=(a,b,share)=>{
      const count=w*share;
      a.setAttribute('width',String(count));
      b.setAttribute('x',String(left+count));
      b.setAttribute('width',String(w-count));
    };
    const update=()=>{
      const rate=Number(input.value);
      const truth=rate*10;
      const not=1000-truth;
      const tp=truth*4/5;
      const fp=not/5;
      const ppv=tp/(tp+fp);
      const shown=(ppv*100).toFixed(1)+'%';
      stack(barTruth,barNot,truth/1000);
      stack(tpBar,fpBar,ppv);
      input.setAttribute('aria-valuetext','真の陽性者の割合 '+rate+'%');
      chart.setAttribute('aria-label','千人に換算すると真の陽性が'+truth+'人、真の陰性が'+not+'人。検査で陽性の人は'+(tp+fp)+'人、そのうち真陽性'+tp+'人、偽陽性'+fp+'人で、陽性的中率は約'+shown+'。');
      popLabel.textContent='真の陽性 '+truth+' ｜ 真の陰性 '+not;
      posLabel.textContent='真陽性 '+tp+' ｜ 偽陽性 '+fp;
      rateLabel.textContent='感度80%、特異度80%（固定）。真の陽性者は全体の'+rate+'%。';
      output.textContent='陽性的中率：'+tp+' ÷ ('+tp+' + '+fp+') ≈ '+shown;
    };
    update();
    input.addEventListener('input',update);
    fig.querySelector('[data-viz-control]').hidden=false;
  }


  function initNormal(fig) {
    const mean=fig.querySelector('#normal-mean');
    const scale=fig.querySelector('#normal-scale');
    const chart=fig.querySelector('svg');
    const curve=fig.querySelector('[data-normal-curve]');
    const area=fig.querySelector('[data-normal-area]');
    const center=fig.querySelector('[data-normal-center]');
    const peak=fig.querySelector('[data-normal-peak]');
    const title=fig.querySelector('[data-normal-title]');
    const height=fig.querySelector('[data-normal-height]');
    const bounds=fig.querySelector('[data-normal-interval]');
    const substitution=fig.querySelector('[data-normal-substitution]');
    const x=v=>42+(v+5)/13*276;
    const y=d=>321-d/.86*110;
    const xy=(px,py)=>px.toFixed(2)+','+py.toFixed(2);
    const format=v=>String(v).replace(/^-/,'−');
    const update=()=>{
      const m=Number(mean.value), s=Number(scale.value);
      const density=v=>Math.exp(-(((v-m)/s)**2)/2)/(s*Math.sqrt(2*Math.PI));
      const trace=(lo,hi,n)=>Array.from({length:n+1},(_,i)=>{
        const v=lo+(hi-lo)*i/n;
        return xy(x(v),y(density(v)));
      });
      curve.setAttribute('points',trace(-5,8,136).join(' '));
      area.setAttribute('points',[xy(x(m-s),321), ...trace(m-s,m+s,72), xy(x(m+s),321)].join(' '));
      const top=density(m);
      center.setAttribute('x1',String(x(m)));
      center.setAttribute('x2',String(x(m)));
      center.setAttribute('y2',String(y(top)));
      peak.setAttribute('cx',String(x(m)));
      peak.setAttribute('cy',String(y(top)));
      peak.dataset.mu=String(m);
      peak.dataset.sigma=String(s);
      height.setAttribute('x',String(x(m)+9));
      height.setAttribute('y',String(Math.max(234,y(top)-8)));
      height.textContent=top.toFixed(4);
      title.textContent='変換後：中心'+format(m)+'・標準偏差'+s;
      bounds.textContent='上の−1〜1に、下の'+format(m-s)+'〜'+format(m+s)+'が対応します。';
      substitution.textContent='中心での密度：0.3989 ÷ '+s+' ≈ '+top.toFixed(4)+'。塗った範囲は上下とも約68.27%。';
      mean.setAttribute('aria-valuetext','平均 '+format(m));
      scale.setAttribute('aria-valuetext','標準偏差 '+s);
      chart.setAttribute('aria-label','上下は同じ縮尺。標準正規は中心0、標準偏差1、ピーク約0.3989。変換後は平均'+format(m)+'、標準偏差'+s+'、ピーク約'+top.toFixed(4)+'。塗りは上の−1から1と、下の'+format(m-s)+'から'+format(m+s)+'で、面積は約68.27パーセントで同じ。');
    };
    update();
    mean.addEventListener('input',update);
    scale.addEventListener('input',update);
    fig.querySelector('[data-viz-control]').hidden=false;
  }


  function start() {
    for(const fig of document.querySelectorAll('[data-textbook-viz]')) {
      if(fig.dataset.textbookViz==='sufficiency') initSufficiency(fig);
      if(fig.dataset.textbookViz==='testing') initTesting(fig);
      if(fig.dataset.textbookViz==='diagnostic') initDiagnostic(fig);
      if(fig.dataset.textbookViz==='normal') initNormal(fig);
    }
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
