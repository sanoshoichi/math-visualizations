const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {JSDOM}=require('jsdom');
const root=join(__dirname,'..','statistics');
const read=relative=>readFileSync(join(root,relative),'utf8');
const near=(actual,expected,tol=1e-9)=>assert.ok(Math.abs(actual-expected)<tol,actual+' != '+expected);
function actualPage(page) {
  const dom=new JSDOM(read(page+'/index.html'),{runScripts:'outside-only'});
  dom.window.eval(read('textbook-viz.js'));
  dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
  return dom;
}
function input(window,element,value) {
  element.value=String(value);
  element.dispatchEvent(new window.Event('input',{bubbles:true}));
}
test('the same Bernoulli sample shows sufficient count and insufficient maximum as p changes',()=>{
  const dom=actualPage('grade-1/estimation'), w=dom.window;
  try {
    const f=w.document.getElementById('viz-sufficiency-compress');
    const control=f.querySelector('input');
    assert.equal(control.value,'25');
    assert.equal(control.closest('[data-viz-control]').hidden,false);
    for(const p of [.2,.25,.5,.75,.8]){
      input(w,control,p*100);
      const samples=Array.from({length:8},(_,i)=>i.toString(2).padStart(3,'0'));
      const weight=s=>[...s].reduce((x,b)=>x*(b==='1'?p:1-p),1);
      const probability=(s,c)=>weight(s)/samples.filter(c).reduce((x,b)=>x+weight(b),0);
      const width=id=>+f.querySelector('[data-viz-bar="'+id+'"]').getAttribute('width')/(237*3);
      near(width('equal1'),probability('100',s=>s.match(/1/g)?.length===1));
      near(width('max-one'),probability('100',s=>s.includes('1')));
      near(width('max-two'),probability('110',s=>s.includes('1')));
      assert.match(f.querySelector('[data-viz-one]').textContent,new RegExp(probability('100',s=>s.includes('1')).toFixed(3)+'$'));
      assert.match(f.querySelector('[data-viz-two]').textContent,new RegExp(probability('110',s=>s.includes('1')).toFixed(3)+'$'));
    }
  } finally {w.close();}
});
test('only the lower distribution changes and the rejection event stays K=5',()=>{
  const dom=actualPage('grade-1/testing'), w=dom.window;
  try {
    const f=w.document.getElementById('viz-null-vs-power');
    const control=f.querySelector('input');
    const nullBars=[...f.querySelectorAll('[data-probability]:not([data-test-bar])')];
    const before=nullBars.map(e=>e.getAttribute('height'));
    assert.equal(control.value,'80');
    for(const p of [.5,.65,.8,.95]){
      input(w,control,p*100);
      const counts=Array.from({length:6},()=>0);
      for(let i=0;i<32;i++){
        const bits=i.toString(2).padStart(5,'0');
        const k=[...bits].filter(b=>b==='1').length;
        counts[k]+=[...bits].reduce((x,b)=>x*(b==='1'?p:1-p),1);
      }
      const bars=[...f.querySelectorAll('[data-test-bar]')];
      bars.forEach((bar,k)=>{
        near(+bar.dataset.probability,counts[k]);
        near(+bar.getAttribute('height')/85*.8,counts[k]);
      });
      assert.deepEqual(nullBars.map(e=>e.getAttribute('height')),before);
      assert.match(f.querySelector('[data-test-power]').textContent,new RegExp(counts[5].toFixed(5)+'$'));
    }
  } finally {w.close();}
});
test('Gamma and Beta pictures distinguish a density height from independently integrated areas',()=>{
  const dom=new JSDOM(read('probability/index.html'));
  try {
    const d=dom.window.document;
    const f=d.getElementById('viz-gamma-height-area');
    const b=d.getElementById('viz-beta-height-area');
    assert.equal(f.closest('details').id,'gamma-guide');
    assert.equal(b.closest('details').id,'beta');
    const integrate=(fn,a,b)=>{
      let val=0;
      const slices=12000, dx=(b-a)/slices;
      for(let i=0;i<slices;i++)val+=fn(a+(i+.5)*dx)*dx;
      return val;
    };
    const area=integrate(x=>x*Math.exp(-x),0,1);
    const readPoint=(root,range,y0,height)=>{
      const dot=root.querySelector('circle.'+(root===f?'tv-secondary':'tv-primary'));
      return (y0-+dot.getAttribute('cy'))/height*range;
    };
    near(readPoint(f,1,271,90),area,0.0002);
    near(readPoint(b,2,120,90),1,0.0002);
    near(integrate(x=>2*x,0,.5),.25);
    near(integrate(x=>2*(1-x),0,.5),.75);
    assert.match(f.querySelector('figcaption').textContent,/0\.264/);
    assert.match(b.querySelector('figcaption').textContent,/3\/4/);
  } finally {dom.window.close();}
});

const lessonPaths=[
  'probability',
  ...['estimation','testing','methods','applied-common','humanities','social-science','science','medical'].map(x=>'grade-1/'+x),
  ...['probability','inference','regression','multivariate','survey','computation'].map(x=>'pre-1/'+x)
];
function figure(lesson,id,check){
  const dom=new JSDOM(read(lesson+'/index.html'));
  try {
    const root=dom.window.document.getElementById('viz-'+id);
    assert.ok(root,id);
    check(root);
  } finally {dom.window.close();}
}
test('each Grade 1 lesson has an accessible diagram with rendered-math-compatible definitions',()=>{
  const katex=require('katex');
  const all=new Set();
  for(const lesson of lessonPaths){
    const dom=new JSDOM(read(lesson+'/index.html'));
    try {
      const d=dom.window.document, figures=[...d.querySelectorAll('figure.textbook-viz')];
      assert.ok(d.querySelector('link[href$="/textbook-viz.css"]'),lesson);
      assert.ok(figures.length,lesson);
      for(const f of figures){
        assert.ok(f.id.startsWith('viz-'));
        assert.ok(!all.has(f.id),f.id);
        all.add(f.id);
        assert.ok(f.querySelector('figcaption').textContent.trim().length>15,f.id);
        const chart=f.querySelector('svg');
        assert.ok(chart&&chart.getAttribute('role')==='img'&&chart.getAttribute('aria-label').length>30,f.id);
        for(const el of f.querySelectorAll('[data-tex]')){
          assert.doesNotThrow(()=>katex.renderToString(el.dataset.tex,{throwOnError:true,strict:'ignore'}),f.id+' '+el.dataset.tex);
        }
      }
    } finally {dom.window.close();}
  }
});
test('likelihood points and interval coverage use different axes and independent calculations',()=>{
  figure('grade-1/estimation','likelihood-shape',f=>{
    const xvalues=[.3,.6,.9];
    const probs=xvalues.map(p=>(1-p)*p*p*p*(1-p));
    const points=[...f.querySelectorAll('circle[data-p]')];
    points.forEach((m,i)=>{
      near(+m.dataset.p,xvalues[i]);
      near(+m.dataset.likelihood,probs[i],1e-7);
      near((163-+m.getAttribute('cy'))/135*.04,probs[i],3e-6);
    });
    assert.ok(probs[1]>probs[0]&&probs[1]>probs[2]);
  });
  figure('grade-1/estimation','ci-repeat',f=>{
    const lines=[...f.querySelectorAll('[data-mean]')];
    const length=2*(1.96*4/Math.sqrt(16));
    assert.deepEqual(lines.map(line=>line.dataset.covers),['false','true','true','true','false']);
    for(const line of lines){
      const {lower,upper,mean,covers}=line.dataset;
      near(+upper-+lower,length);
      near((+upper+ +lower)/2,+mean);
      assert.equal(+lower<=10 && 10<=+upper,covers==='true');
      near(+line.getAttribute('x2')-+line.getAttribute('x1'),282*length/(14.2-5.8),0.02);
    }
  });
});
test('least-squares residuals are orthogonal to both fitted columns in the diagram',()=>{
  figure('grade-1/methods','regression-residuals',f=>{
    const obs=[1,3,4], points=[...f.querySelectorAll('circle[data-residual]')];
    const frac=s=>{const [a,b]=s.split('/').map(Number);return a/(b||1);};
    const res=points.map(p=>frac(p.dataset.residual));
    near(res.reduce((x,y)=>x+y,0),0);
    near(res.reduce((x,y,i)=>x+y*i,0),0);
    near(res.reduce((x,y)=>x+y*y,0),1/6);
    const predicted=res.map((r,i)=>obs[i]-r);
    near(predicted[2]-predicted[1],predicted[1]-predicted[0]);
    points.forEach((m,i)=>near(((214+69*1.30)-+m.getAttribute('cy'))/(69*1.30)*.91-.42,res[i],.00015));
  });
});
test('the design and panel pictures isolate a composition change versus a within-unit change',()=>{
  figure('grade-1/applied-common','design-compose',f=>{
    const bars=[...f.querySelectorAll('[data-high-pct]')];
    const mean=bar=>60+20*+bar.dataset.highPct/100;
    assert.deepEqual(bars.map(mean),[76,64]);
    bars.forEach(bar=>near(+bar.getAttribute('width')/218,+bar.dataset.highPct/100,0.00003));
    assert.match(f.querySelector('figcaption').textContent,/76/);
    assert.match(f.querySelector('figcaption').textContent,/64/);
  });
  figure('grade-1/social-science','panel-within-person',f=>{
    const calc=[];
    for(const person of ['A','B']){
      const [a,b,d]=[...f.querySelectorAll('[data-person="'+person+'"]')].map(e=>e.dataset);
      const delta=[+b.x-a.x,+b.y-a.y];
      assert.deepEqual([+d.dx,+d.dy],delta);
      calc.push(delta);
    }
    near(calc.reduce((s,[a,b])=>s+a*b,0)/calc.reduce((s,[a])=>s+a*a,0),1.6);
  });
});
test('MDS point coordinates keep all distances when centered',()=>{
  figure('grade-1/humanities','mds-translation',f=>{
    const coords=[...f.querySelectorAll('[data-position]')].map(p=>({...p.dataset,cx:+p.getAttribute('cx')}));
    const numeric=s=>{const [a,b]=s.split('/').map(Number); return a/(b||1);};
    near(coords.slice(3).reduce((acc,d)=>acc+numeric(d.position),0),0);
    for(const row of [coords.slice(0,3),coords.slice(3)]){
      const v=row.map(d=>numeric(d.position)),x=row.map(d=>d.cx);
      near(v[1]-v[0],1);
      near(v[2]-v[1],2);
      near(x[2]-x[1],2*(x[1]-x[0]),.03);
    }
  });
});
test('academic examples keep risk, odds, cumulative risk and instantaneous hazard distinct',()=>{
  figure('grade-1/medical','risk-odds-denominators',f=>{
    const summary=['A群','B群'].map(group=>{
      const squares=[...f.querySelectorAll('[data-group="'+group+'"]')];
      const event=squares.filter(e=>e.dataset.event==='true').length;
      return [event/squares.length,event/(squares.length-event)];
    });
    near(summary[0][0]/summary[1][0],2);
    near(summary[0][1]/summary[1][1],2.25);
  });
  figure('grade-1/medical','hazard-risk-ratio',f=>{
    const mark=f.querySelector('[data-risk-ratio]'), t=+mark.dataset.t;
    const cum=(lambda,x)=>-Math.expm1(-lambda*x);
    near(+mark.dataset.riskRatio,cum(.02,t)/cum(.01,t),.000001);
    near((163-+mark.getAttribute('cy'))/136*1.13+1,cum(.02,t)/cum(.01,t),.0001);
    assert.ok(f.querySelector('circle.tv-open'),'limit at zero is not a defined ratio');
  });
});
test('noncentral tail uses the same cutoff but a distinct conditional normal mixture',()=>{
  const integrate=(fn,a,b,n=20000)=>{
    let val=0; const step=(b-a)/n;
    for(let i=0;i<n;i++)val+=fn(a+(i+.5)*step)*step;
    return val;
  };
  const upperTail=z=>{
    const t=1/(1+.2316419*Math.abs(z));
    const positive=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
    return z>0?positive:1-positive;
  };
  const gamma11=Array.from({length:11},(_,i)=>i+1).reduce((a,b)=>a*b,1);
  const density=u=>u**11*Math.exp(-u/2)/(2**12*gamma11);
  function mixture(c,delta){return integrate(u=>upperTail(c*Math.sqrt(u/24)-delta)*density(u),0,150);}
  let lo=1,hi=2;
  for(let i=0;i<35;i++){
    const mid=(lo+hi)/2;
    if(mixture(mid,0)>.05)lo=mid; else hi=mid;
  }
  figure('pre-1/probability','noncentral-rejection-tail',f=>{
    const c=(lo+hi)/2; near(c,1.711,.0002);
    const amounts=[...f.querySelectorAll('[data-tail-probability]')];
    amounts.forEach(e=>near(+e.dataset.tailProbability,mixture(c,+e.dataset.delta),.000005));
    assert.ok(+amounts[1].dataset.tailProbability>.6);
  });
});
test('Uniform examples share support; logit arrows share a multiplicative rather than additive effect',()=>{
  figure('pre-1/inference','uniform-same-maximum',f=>{
    const xs=['A','B'].map(k=>[...f.querySelectorAll('[data-sample="'+k+'"]')].map(e=>+e.dataset.x));
    assert.notDeepEqual(xs[0],xs[1]);
    for(const m of f.querySelectorAll('[data-likelihood]')){
      const actual=x=>x.map(a=>a<=+m.dataset.theta?1/+m.dataset.theta:0).reduce((a,b)=>a*b,1);
      xs.forEach(x=>near(+m.dataset.likelihood,actual(x),.000001));
    }
    assert.ok(f.querySelector('circle[data-boundary="left-limit"]'));
  });
  figure('pre-1/regression','logit-equal-shifts',f=>{
    const examples=['A','B'].map(x=>[...f.querySelectorAll('circle[data-case="'+x+'"]')].map(e=>+e.dataset.prob));
    const odds=p=>p/(1-p);
    examples.forEach(([a,b])=>near(odds(b)/odds(a),3));
    assert.notEqual(examples[0][1]-examples[0][0],examples[1][1]-examples[1][0]);
  });
});
test('Markov routes, MAR imputation and Beta posterior are checked from their assumed inputs',()=>{
  figure('pre-1/multivariate','markov-two-steps',f=>{
    const P=[[.8,.2],[.3,.7]];
    const mid=[...f.querySelectorAll('[data-probability]')].map(e=>+e.dataset.probability);
    mid.forEach((p,k)=>near(p,P[0][k]*P[k][1]));
    near(mid.reduce((x,y)=>x+y,0),.30);
  });
  figure('pre-1/survey','survey-missing-expectation',f=>{
    const groups=[['会員',40],['非会員',10]];
    let total=0;
    for(const [key,answers] of groups){
      const n=+f.querySelector('[data-group="'+key+'"][data-observed]').dataset.observed;
      const imputed=f.querySelector('[data-group="'+key+'"][data-expected]');
      near(+imputed.dataset.expected,(50-answers)*n/answers);
      near(+imputed.getAttribute('width')/224*50,+imputed.dataset.expected,.002);
      total+=n+ +imputed.dataset.expected;
    }
    near(total/100,.50);
  });
  figure('pre-1/computation','beta-prior-posterior',f=>{
    const observed=[1,1,1,0];
    const weighted=theta=>theta*(1-theta)*observed.reduce((r,y)=>r*(y?theta:1-theta),1);
    let numerator=0,denominator=0;
    for(let i=0;i<10000;i++){const x=(i+.5)/10000; const a=weighted(x); numerator+=x*a; denominator+=a;}
    near(+f.querySelector('[data-center="posterior"]').dataset.theta,numerator/denominator,1e-7);
    near(+f.querySelector('[data-center="prior"]').dataset.theta,.50);
  });
});

test('normal peak, interval width and shaded area respond independently to center and scale',()=>{
  const dom=actualPage('probability'), w=dom.window;
  try {
    const f=w.document.getElementById('viz-normal-location-scale');
    const mean=f.querySelector('#normal-mean'), scale=f.querySelector('#normal-scale');
    const curve=f.querySelector('[data-normal-curve]'), area=f.querySelector('[data-normal-area]');
    const x=v=>42+(v+5)/13*276;
    const y=d=>321-d/.86*110;
    const parse=node=>node.getAttribute('points').split(' ').map(t=>t.split(',').map(Number));
    const numericArea=node=>{
      const pts=parse(node).concat([parse(node)[0]]);
      return Math.abs(pts.slice(1).reduce((a,[x,y],i)=>a+pts[i][0]*y-x*pts[i][1],0)/2)*(13/276)*(.86/110);
    };
    let expected=0;
    for(let i=0;i<12000;i++){
      const z=-1+2*(i+.5)/12000;
      expected+=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*2/12000;
    }
    near(numericArea(f.querySelector('polygon.tv-primary.tv-area')),expected,.00016);
    for(const [m,s] of [[-1,.5],[0,1],[1.5,1.75],[2,2],[3,2.5]]){
      input(w,mean,m);
      input(w,scale,s);
      const peak=f.querySelector('[data-normal-peak]');
      near(+peak.getAttribute('cx'),x(m));
      near(+peak.getAttribute('cy'),y(1/(s*Math.sqrt(2*Math.PI))));
      const endpoints=parse(area);
      near(endpoints[0][0],x(m-s),.006);
      near(endpoints.at(-1)[0],x(m+s),.006);
      near(numericArea(area),expected,.00018);
      assert.ok(parse(curve).length>=100);
      assert.match(f.querySelector('[data-normal-substitution]').textContent,/68\.27%/);
      assert.equal(scale.getAttribute('aria-valuetext'),'標準偏差 '+s);
    }
  } finally {w.close();}
});
test('the prevalence control changes the condition denominator, not sensitivity or specificity',()=>{
  const dom=actualPage('grade-1/medical'), w=dom.window;
  try {
    const f=w.document.getElementById('viz-diagnostic-conditional-direction');
    const control=f.querySelector('input');
    for(const prior of [1,10,40,50,72,90]){
      input(w,control,prior);
      const pop=1000;
      const cases=prior/100*pop;
      const truePositive=cases*.8;
      const falsePositive=(pop-cases)*.2;
      const ratio=truePositive/(truePositive+falsePositive);
      near(+f.querySelector('[data-diagnostic-truth]').getAttribute('width')/261,cases/pop);
      near(+f.querySelector('[data-diagnostic-tp]').getAttribute('width')/261,ratio);
      near(+f.querySelector('[data-diagnostic-fp]').getAttribute('width')/261,1-ratio);
      assert.ok(f.querySelector('[data-diagnostic-result]').textContent.endsWith((ratio*100).toFixed(1)+'%'));
      assert.match(f.querySelector('[data-diagnostic-rate]').textContent,/感度80%、特異度80%/);
    }
  } finally {w.close();}
});
test('the Fisher and test design diagrams use correctly evaluated, distinct likelihood quantities',()=>{
  figure('grade-1/estimation','fisher-loglik-curvature',f=>{
    for(const m of f.querySelectorAll('[data-relative]')){
      const n=+m.dataset.n;
      const ll=(x,mu)=>-.5*Math.log(2*Math.PI*2**2)-(x-mu)**2/(2*2**2);
      near(+m.dataset.relative,n*(ll(10,11)-ll(10,10)));
    }
  });
  figure('grade-1/testing','likelihood-wald-score',f=>{
    const ll=x=>Math.log(5*x**4*(1-x));
    for(const m of f.querySelectorAll('[data-candidate]')){
      near(+m.dataset.logGap,ll(+m.dataset.candidate)-ll(.8),.000001);
    }
    const s=(ll(.500001)-ll(.499999))/(2e-6);
    near(s,6,.000003);
    assert.match(f.querySelector('figcaption').textContent,/2\.8125/);
  });
});
test('paired comparisons and experimental blocks preserve which observations belong together',()=>{
  figure('grade-1/methods','pairs-changed-only',f=>{
    const b=+f.querySelector('[data-improvement]').dataset.improvement;
    const c=+f.querySelector('[data-deterioration]').dataset.deterioration;
    assert.deepEqual([b-c,b+c],[6,10]);
  });
  figure('grade-1/science','block-day-comparison',f=>{
    const table=[1,2].map(i=>[...f.querySelectorAll('[data-day="'+i+'"]')].map(m=>+m.dataset.y));
    assert.deepEqual(table.map(([a,b])=>b-a),[2,2]);
    near(table[1][1]-table[0][0],7);
  });
});
test('DID and measurement-model examples mark the difference between modeled and observed quantities',()=>{
  figure('grade-1/humanities','did-counterfactual',f=>{
    const score=id=>+f.querySelector('[data-series="'+id+'"]').dataset.score;
    const comparisonChange=score('B1')-score('B0');
    near(score('A0-counterfactual'),score('A0')+comparisonChange);
    near(score('A1')-score('A0-counterfactual'),6);
    const modeled=f.querySelector('[data-series="A0-counterfactual"]');
    assert.ok(modeled.classList.contains('tv-open'));
  });
  figure('grade-1/humanities','factor-shared-arrows',f=>{
    const loading=[...f.querySelectorAll('[data-loading]')].map(s=>+s.dataset.loading);
    for(let j=1;j<=2;j++){
      const common=+f.querySelector('[data-common][data-item="'+j+'"]').dataset.common;
      const unique=+f.querySelector('[data-unique][data-item="'+j+'"]').dataset.unique;
      near(common,loading[j-1]**2);
      near(common+unique,1);
    }
    near(loading[0]*loading[1],.48);
  });
  figure('grade-1/humanities','latent-condition-reverse',f=>{
    const calculations=[[.8,.5],[.2,.25]];
    const people=[...f.querySelectorAll('[data-class]')].map((s,i)=>{
      const both=+s.dataset.both;
      near(both,+s.dataset.population*calculations[i][0]*calculations[i][1]);
      return both;
    });
    near(people[0]/(people[0]+people[1]),16/19);
  });
});
test('same supply shift and observation give recomputable equilibrium and filter updates',()=>{
  figure('grade-1/social-science','iv-shift-supply',f=>{
    const points=[...f.querySelectorAll('[data-z]')];
    for(const pt of points){
      const {z,price,quantity}=pt.dataset;
      near(+quantity,14-2*+price);
      near(+quantity,2+ +price-3*+z);
    }
    near((+points[1].dataset.quantity-points[0].dataset.quantity)/(points[1].dataset.price-points[0].dataset.price),-2);
  });
  figure('grade-1/applied-common','kalman-more-precise',f=>{
    const pts=[...f.querySelectorAll('[data-variance]')];
    pts.forEach(e=>near(+e.dataset.updated,5+4/(1+ +e.dataset.variance)));
    near(+pts[1].dataset.updated,7);
  });
});
test('the supporting examples use independently checked log changes and likelihood ratios',()=>{
  figure('pre-1/probability','delta-log-near-mean',f=>{
    for(const m of f.querySelectorAll('[data-sample-mean]')) {
      near(+m.dataset.logChange,Math.log(+m.dataset.sampleMean)-Math.log(2),.000001);
    }
  });
  figure('pre-1/inference','selection-support-ratio',f=>{
    const density=(x,theta)=>x>theta?2/Math.PI/(1+(x-theta)**2):0;
    for(const m of f.querySelectorAll('[data-theta]')){
      const theta=+m.dataset.theta;
      const ratio=density(1,theta)*density(2,theta)/(density(1,theta)*density(3,theta));
      near(+m.dataset.ratio,ratio);
    }
    assert.ok(f.querySelector('[data-ratio-boundary]').classList.contains('tv-open'));
  });
});
test('the two constrained fits are genuine minima over their distinct geometries',()=>{
  figure('pre-1/regression','penalty-regions',f=>{
    const pts=Object.fromEntries([...f.querySelectorAll('[data-solution]')].map(m=>[m.dataset.solution,[+m.dataset.u1,+m.dataset.u2]]));
    const loss=(x,y)=>(x-3)**2+(y-1)**2;
    const {lasso,ridge}=pts;
    near(Math.abs(lasso[0])+Math.abs(lasso[1]),1.5);
    near(Math.hypot(...ridge),1.5,.000002);
    assert.equal(lasso[1],0);
    assert.ok(ridge[1]>0);
    for(let i=-150;i<=150;i++)for(let j=-150;j<=150;j++){
      const x=i/100,y=j/100;
      if(Math.abs(x)+Math.abs(y)<=1.5)assert.ok(loss(...lasso)<=loss(x,y)+.00001);
      if(x*x+y*y<=1.5**2)assert.ok(loss(...ridge)<=loss(x,y)+.00001);
    }
  });
});
test('the sample designs and bootstrap preserve all actual sampling units',()=>{
  figure('pre-1/survey','sampling-units',f=>{
    const pick=method=>[0,1,2].map(i=>f.querySelectorAll('[data-scheme="'+method+'"][data-school="'+i+'"][data-selected="true"]').length);
    assert.deepEqual(pick(0),[2,2,2]);
    assert.deepEqual(pick(1),[0,6,0]);
  });
  figure('pre-1/multivariate','kmeans-two-clusters',f=>{
    const v=[...f.querySelectorAll('[data-case="0"]')].map(x=>+x.dataset.x);
    const [a,b]=[...f.querySelectorAll('[data-boundary]')].map(x=>+x.dataset.boundary);
    const [old1,old2,new1,new2]=[...f.querySelectorAll('[data-center]')].map(x=>+x.dataset.center);
    near(a,(old1+old2)/2);
    const group=v.filter(x=>x<a);
    near(new1,group.reduce((r,x)=>r+x,0)/group.length,.000001);
    near(b,(new1+new2)/2,.000001);
    assert.deepEqual(v.map(x=>x<a),v.map(x=>x<b));
  });
  figure('pre-1/computation','bootstrap-exact',f=>{
    const counted=Object.fromEntries([...f.querySelectorAll('[data-sum]')].map(x=>[+x.dataset.sum,+x.dataset.count]));
    const counts={}; let size=0;
    for(const a of [1,2,3])for(const b of [1,2,3])for(const c of [1,2,3]){
      counts[a+b+c]=(counts[a+b+c]||0)+1;
      size++;
    }
    assert.deepEqual(counts,counted);
    near(Object.entries(counted).reduce((r,[k,n])=>r+(+k/3-2)**2*n,0)/size,2/9);
  });
});

test('the rare category and cointegration drawings reproduce their examples with different quantities',()=>{
  figure('grade-1/humanities','ca-rare-category',f=>{
    const amounts=[...f.querySelectorAll('[data-contrib]')];
    const profiles=[[.90,.10],[1,0]];
    assert.equal(amounts.length,2);
    amounts.forEach((bar,j)=>{
      const p=(profiles[0][j]+profiles[1][j])/2;
      const contribution=(profiles[0][j]-profiles[1][j])**2/p;
      near(+bar.dataset.share,p);
      near(+bar.dataset.contrib,contribution,.000001);
      near(+bar.getAttribute('width')/239*.2,contribution,.00002);
    });
  });
  figure('grade-1/social-science','cointegration-shared-trend',f=>{
    const z=f.querySelector('[data-z]').dataset;
    const x=f.querySelector('[data-x]').dataset;
    const r=f.querySelector('[data-residual]').dataset;
    assert.equal(z.t,x.t);
    assert.equal(x.t,r.t);
    near(+z.z-2*+x.x,+r.residual);
    near(+r.residual,-.5);
  });
});
