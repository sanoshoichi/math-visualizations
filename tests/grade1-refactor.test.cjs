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
