const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const {join}=require('node:path');
const {JSDOM}=require('jsdom');
const katex=require('katex');
const root=join(__dirname,'..');
const path='statistics/grade-1/memorization/';
const near=(a,b,d=1e-6)=>assert.ok(Math.abs(a-b)<d,a+' != '+b);
function read(relative) {return readFileSync(join(root,relative),'utf8');}
function study(check) {
  const dom=new JSDOM(read(path+'index.html'),{url:'https://math.test/project/'+path});
  try {check(dom.window.document);} finally {dom.window.close();}
}
test('memorization is a peer of the Grade 1 branches and has one path back to its hub',()=>{
  const hub=new JSDOM(read('statistics/grade-1/index.html'));
  const map=new JSDOM(read('sitemap/index.html'));
  try {
    const h=hub.window.document, t=map.window.document;
    const routes=[...h.querySelectorAll('.tree-cards > li > a')];
    assert.deepEqual(routes.map(a=>a.textContent),['統計数理','統計応用','基礎・補講','覚え方']);
    const parent=t.querySelector('[data-tree-node="statistics/grade-1/"]').closest('li');
    const peers=[...parent.querySelector(':scope > ul').children].map(el=>el.querySelector('a'));
    assert.deepEqual(peers.map(a=>a.textContent),routes.map(a=>a.textContent));
    assert.equal(peers.at(-1).dataset.treeNode,path);
    assert.equal(t.querySelectorAll('[data-tree-node="'+path+'"]').length,1);
    study(doc=>{
      assert.equal(doc.title,'覚え方｜統計検定1級 · 数学の可視化');
      assert.equal(doc.querySelector('main h1').textContent,'覚え方');
      assert.deepEqual([...doc.querySelectorAll('.course-crumb a')].map(x=>x.getAttribute('href')),['../../../','../../','../']);
      assert.equal(doc.querySelector('[aria-current="page"]').textContent,'覚え方');
    });
  } finally {hub.window.close();map.window.close();}
});
test('every recall exercise starts with a prompt and its answer is closed by default',()=>study(doc=>{
  const units=[...doc.querySelectorAll('section.memo-block')];
  assert.equal(units.length,6);
  assert.equal(units[0].id,'normal-reconstruction');
  const nav=[...doc.querySelectorAll('.memo-toc a')].map(a=>a.hash.slice(1));
  assert.deepEqual(nav,units.map(el=>el.id));
  for(const s of units) {
    assert.ok(s.querySelector('.memo-prompt').textContent.includes('最初に'),s.id);
    const challenge=s.querySelector('.memo-exercise');
    assert.ok(challenge.firstElementChild.textContent.startsWith('見ずに確認：'),s.id);
    const answer=challenge.querySelector('details');
    assert.ok(!answer.open,s.id);
    assert.equal(answer.firstElementChild.tagName,'SUMMARY');
    assert.ok(answer.querySelector('p').textContent.length>25,s.id);
  }
  for(const node of doc.querySelectorAll('[data-tex]')){
    assert.doesNotThrow(()=>katex.renderToString(node.dataset.tex,{throwOnError:true,strict:'ignore'}),node.dataset.tex);
  }
  assert.match(doc.querySelector('.memo-note').textContent,/暗記の指定ではありません/);
}));
test('memorization examples independently reproduce the normal scaling and count / waiting patterns',()=>study(doc=>{
  const chart=doc.getElementById('normal-reconstruction');
  const f=(x,m,s)=>Math.exp(-((x-m)**2)/(2*s*s))/(Math.sqrt(2*Math.PI)*s);
  near(f(12,10,2),.1210,.00002);
  near(f(7,4,3),.0807,.00006);
  assert.match(chart.textContent,/0\.1210/);
  assert.match(chart.querySelector('details').textContent,/0\.0807/);
  assert.match(chart.textContent,/0\.8413/);
  const mass=Array.from({length:4},(_,k)=>Array.from({length:8},(_,i)=>i.toString(2).padStart(3,'0')).filter(b=>[...b].filter(x=>x==='1').length===k).length/8);
  near(mass[0]+mass[1],.5);
  assert.match(doc.getElementById('pmf-pdf-cdf').textContent,/1\/8\+3\/8=1\/2/);
  const count=Math.exp(-1)*(1+1);
  near(count,2/Math.E);
  assert.match(doc.getElementById('count-and-wait').textContent,/2\/e/);
  assert.match(doc.getElementById('count-and-wait').textContent,/1\/4/);
}));
test('the linked reference anchors all exist on their canonical pages',()=>study(doc=>{
  const base=new URL(doc.URL);
  const pages=new Map();
  for(const a of doc.querySelectorAll('.memo-next a[href]')) {
    const url=new URL(a.getAttribute('href'),base);
    const rel=url.pathname.replace(/^\/project\//,'')+'index.html';
    assert.ok(existsSync(join(root,rel)),rel);
    if(!pages.has(rel))pages.set(rel,new JSDOM(read(rel)));
    assert.ok(pages.get(rel).window.document.getElementById(url.hash.slice(1)),a.href);
  }
  for(const d of pages.values())d.window.close();
}));
