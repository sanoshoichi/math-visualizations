const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {JSDOM} = require('jsdom');
const katex = require('katex');
const root=join(__dirname,'..');
const chapters=['probability','estimation','testing','methods','applied-common','humanities','social-science','science','medical'];
const page = name => name==='probability'?'statistics/probability/index.html':`statistics/grade-1/${name}/index.html`;
const read = path => readFileSync(join(root,path),'utf8');
test('Grade 1 chapter goals, recall solutions, math and TOC targets',()=>{
 for(const ch of chapters){
   const d=new JSDOM(read(page(ch))).window.document;
   assert.equal(d.querySelectorAll('.study-route').length,1,ch);
   assert.equal(d.querySelectorAll('.study-recall-end details').length,1,ch);
   for(const a of d.querySelectorAll('.tree-toc a[href^="#"]')){
     const target=d.getElementById(a.getAttribute('href').slice(1));
     assert.equal(a.textContent.trim(),target.querySelector('h2').textContent.trim(),ch);
   }
   for(const e of d.querySelectorAll('[data-tex]')) katex.renderToString(e.dataset.tex,{throwOnError:true,strict:'ignore'});
 }
});
test('CR projection: geometry and numerical outputs match independent enumeration',()=>{
 const dom=new JSDOM(read(page('estimation')),{runScripts:'outside-only'});
 const w=dom.window,d=w.document;
 w.eval(read('statistics/cr-projection.js'));
 d.dispatchEvent(new w.Event('DOMContentLoaded'));
 const input=d.getElementById('cr-n');
 for(const n of [1,2,4,12]){
   input.value=n;input.dispatchEvent(new w.Event('input'));
   // Enumerate all equally likely Bernoulli samples with p=1/2.
   let variance=0,rest=0,cross=0;
   for(let bits=0;bits<2**n;bits++){
     const k=bits.toString(2).split('1').length-1;
     const mean=k/n-.5, one=(bits&1)-.5;
     variance+=mean**2/2**n;
     rest+=(one-mean)**2/2**n;
     cross+=mean*(one-mean)/2**n;
   }
   const x=Number(d.getElementById('cr-shadow').getAttribute('cx'));
   const y=Number(d.getElementById('cr-res').getAttribute('y2'));
   assert.ok(Math.abs(((x-42)/300)**2-variance)<1e-12);
   assert.ok(Math.abs(((195-y)/300)**2-rest)<1e-12);
   assert.ok(Math.abs(cross)<1e-12);
   assert.ok(Math.abs(variance+rest-.25)<1e-12);
 }
 dom.window.close();
});
test('uniform likelihood maximum respects support and the figure uses actual density',()=>{
 const L=t=>t>=.8?t**-3:0;
 assert.equal(L(.7),0);
 assert.ok(Math.abs(L(.8)-1.953125)<1e-12);
 assert.equal(L(1),1);
 assert.ok(L(.8)>L(.81));
 const d=new JSDOM(read(page('estimation'))).window.document;
 const dot=d.querySelector('#viz-uniform-likelihood-graph .tv-primary.tv-dot');
 assert.equal(Number(dot.getAttribute('cx')),150);
 assert.ok(Math.abs(Number(dot.getAttribute('cy'))-(180-L(.8)/2.2*145))<.01);
});

test('Inference choice trees retain the conditions and exact versus approximate distributions',()=>{
 const e=new JSDOM(read(page('estimation'))).window.document;
 const t=new JSDOM(read(page('testing'))).window.document;
 for(const [d,id,count] of [[e,'estimation-flow',8],[t,'testing-flow',15]]){
   const tree=d.querySelector('#'+id+' .choice-tree');
   assert.ok(tree);
   assert.ok(tree.querySelectorAll('.choice-leaf').length>=count);
   for(const branch of tree.querySelectorAll('.choice-branch')){
     assert.ok(branch.querySelector(':scope > .choice-question'));
     assert.ok(branch.querySelector(':scope > .choice-children').children.length>=2);
   }
 }
 assert.match(e.getElementById('normal-thread').textContent,/n−1/);
 assert.match(t.getElementById('testing-flow').textContent,/二項検定/);
 assert.match(t.getElementById('testing-flow').textContent,/ポアソン検定/);
 assert.match(t.getElementById('testing-flow').textContent,/適合度/);
 const x=[6,8,10,12,14],mean=x.reduce((a,b)=>a+b)/x.length;
 const q=x.reduce((a,b)=>a+(b-mean)**2,0);
 assert.equal(q,40);assert.equal(q/x.length,8);assert.equal(q/(x.length-1),10);
 assert.ok(Math.abs((10-2.776*Math.sqrt(2))-6.07)<.01);
 const choose=(n,k)=>{let result=1;for(let j=1;j<=k;j++)result=result*(n-j+1)/j;return result};
 const tail=[16,17,18,19,20].reduce((sum,k)=>sum+choose(20,k)/2**20,0);
 assert.ok(Math.abs(tail-.00591)<.00001);
});
