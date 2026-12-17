const { test }=require('node:test');
const assert=require('node:assert/strict');
const { readFileSync }=require('node:fs');
const path=require('node:path');
const { JSDOM }=require('jsdom');
const katex=require('katex');

const page=readFileSync(path.join(__dirname,'../statistics/probability/index.html'),'utf8');
const d=new JSDOM(page).window.document;
test('all 21 distribution guides name the process, boundary, and model alternative before mathematics', ()=>{
  const items=Array.from(d.querySelectorAll('#guide>details[id]'));
  assert.equal(items.length,21);
  assert.equal(new Set(items.map(x=>x.id)).size,21);
  for(const node of items){
    const usage=node.querySelector('.dist-usage');
    assert.equal(node.firstElementChild.nextElementSibling,usage,node.id);
    const labels=Array.from(usage.querySelectorAll('p strong')).map(x=>x.textContent);
    assert.deepEqual(labels.slice(0,3), ['場面と観測する量：','使える条件：','使い分け：']);
    assert.ok(Array.from(usage.children).slice(0,3).every(x=>x.textContent.length>24));
    for(const math of usage.querySelectorAll('[data-tex]'))
      assert.doesNotThrow(()=>katex.renderToString(math.dataset.tex,{strict:'ignore',displayMode:false}));
  }
  const g=d.querySelector('#gamma-guide .dist-usage'), b=d.querySelector('#beta .dist-usage');
  assert.ok(g.textContent.includes('0件と1件')&&g.textContent.includes('0.264'));
  assert.ok(b.textContent.includes('7回成功')&&b.textContent.includes('失敗3回'));
  assert.ok(b.textContent.includes('面積')&&b.textContent.includes('1/4'));
});
