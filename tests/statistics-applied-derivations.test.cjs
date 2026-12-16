const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {JSDOM}=require('jsdom');

const page=(lesson)=>new JSDOM(readFileSync(join(__dirname,'..','statistics',lesson,'index.html'),'utf8'));
const near=(got,want)=>assert.ok(Math.abs(got-want)<1e-10,got+' != '+want);

test('both fractional designs recover the separate effects from the same data model',()=>{
  const dom=page('grade-1/applied-common');
  try {
    const detail=dom.window.document.getElementById('fractional-design-pair');
    assert.ok(detail);
    const C=3, AB=1, outcomes=[];
    for(const sign of [1,-1]) {
      let coef=0;
      for(const a of [-1,1]) for(const b of [-1,1]) {
        const c=sign*a*b;
        const y=10+2*a+4*b+C*c+AB*a*b;
        coef+=c*y/4;
      }
      outcomes.push(coef);
    }
    assert.deepEqual(outcomes,[4,2]);
    assert.deepEqual([(outcomes[0]+outcomes[1])/2,(outcomes[0]-outcomes[1])/2],[3,1]);
    assert.match(detail.textContent,/\(4\+2\)\/2=3/);
  } finally {dom.window.close();}
});

test('variance inflation agrees with the original normal equations, not just the auxiliary R squared',()=>{
  const dom=page('pre-1/regression');
  try {
    const detail=dom.window.document.getElementById('vif-derivation');
    const x=[1,-1,1,-1];
    const independent=[1,1,-1,-1];
    const z=x.map((value,i)=>0.9*value+Math.sqrt(0.19)*independent[i]);
    const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
    const xx=dot(x,x),zz=dot(z,z),xz=dot(x,z);
    const varWithCorrelation=zz/(xx*zz-xz*xz);
    const varWithoutCorrelation=1/xx;
    near(varWithCorrelation/varWithoutCorrelation,100/19);
    assert.match(detail.textContent,/5\.26/);
  } finally {dom.window.close();}
});

test('quadratic classification crossing agrees with the density comparison on both sides',()=>{
  const dom=page('pre-1/multivariate');
  try {
    const detail=dom.window.document.getElementById('qda-two-boundaries');
    assert.match(detail.textContent,/1\.36/);
    const density=(x,sd)=>Math.exp(-x*x/(2*sd*sd))/(sd*Math.sqrt(2*Math.PI));
    const half=Math.sqrt(4*Math.log(4)/3);
    near(half,1.3595559868917453);
    near(density(half,1),density(half,2));
    near(density(-half,1),density(-half,2));
    assert.ok(density(0,1)>density(0,2) && density(2,1)<density(2,2));
  } finally {dom.window.close();}
});

test('the exact fixed-margin residual variance and Pearson statistic agree with the worked table',()=>{
  const dom=page('pre-1/survey');
  try {
    const doc=dom.window.document;
    const cells=[...doc.querySelectorAll('#contingency tbody td')].map(e=>+e.textContent);
    assert.deepEqual(cells,[8,2,10,2,8,10]);
    function combinations(n,k) {
      let result=1; for (let i=1;i<=k;i++) result=result*(n-i+1)/i;
      return result;
    }
    const probabilities=Array.from({length:11},(_,x)=>
      combinations(10,x)*combinations(10,10-x)/combinations(20,10));
    const avg=probabilities.reduce((sum,p,x)=>sum+p*x,0);
    near(avg,5);
    near(probabilities.reduce((sum,p,x)=>sum+p*(x-avg)**2,0),25/19);
    assert.match(doc.querySelector('#adjusted-residual-variance').textContent,/25\/19/);
    const [a,b,_,c,d]=cells;
    const phi=(a*d-b*c)/Math.sqrt((a+b)*(c+d)*(a+c)*(b+d));
    const pearson=[a,b,c,d].reduce((s,x)=>s+(x-5)**2/5,0);
    near(pearson,20*phi*phi);
    near(pearson,7.2);
  } finally {dom.window.close();}
});
