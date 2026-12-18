const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync,existsSync,readdirSync,statSync} = require('node:fs');
const {join,dirname} = require('node:path');
const {JSDOM} = require('jsdom');
const root = join(__dirname,'..');
const load = path => readFileSync(join(root,path),'utf8');
const page = path => new JSDOM(load(path)).window.document;
const video = JSON.parse(load('statistics/grade-1/video-scripts.json'));
const longform=new Map(JSON.parse(load('statistics/grade-1/video-lessons.json')).map(x=>[x.path,x]));
const chapters = ['probability','estimation','testing','methods','applied-common','humanities','social-science','science','medical'];
const pre = ['probability','inference','regression','multivariate','survey','computation'];
const lessonPath = c => c==='probability' ? 'statistics/probability/' : 'statistics/grade-1/'+c+'/';

test('map names each current page exactly once; the same Grade 1 order appears in its hub', () => {
  const tree = page('sitemap/index.html');
  const nodes = [...tree.querySelectorAll('[data-tree-node]')].map(a=>a.dataset.treeNode);
  assert.equal(new Set(nodes).size,nodes.length);
  const paths = nodes.filter(x=>!x.includes('#'));
  assert.ok(paths.includes('statistics/grade-1/'));
  const walk = (folder='') => readdirSync(join(root,folder),{withFileTypes:true}).flatMap(e=>
    e.name.startsWith('.') || e.name==='node_modules' || e.name==='sitemap' || e.name==='backup' ? [] :
    e.isDirectory() ? walk(folder+e.name+'/') :
    e.name==='index.html' && folder && !load(folder+e.name).includes('http-equiv="refresh"') ? [folder] : []);
  assert.deepEqual(paths.sort(),walk().sort());
  const hub=page('statistics/grade-1/index.html');
  const routes=[...hub.querySelectorAll('.tree-cards a')].map(a=>a.getAttribute('href'));
  assert.deepEqual(routes,['theory/','applied/','foundations/','memorization/']);
  const branchLinks=routes.map(r=>tree.querySelector('[data-tree-node="statistics/grade-1/'+r+'"]'));
  assert.ok(branchLinks.every(a=>a && a.closest('li').parentElement===branchLinks[0].closest('li').parentElement));
  const taught=routes.slice(0,2).flatMap(r=>[...page('statistics/grade-1/'+r+'index.html').querySelectorAll('.tree-cards a')].map(a=>a.getAttribute('href')));
  assert.deepEqual(taught,chapters.map(c=>c==='probability'?'../../probability/':'../'+c+'/'));
  for (const link of [...tree.querySelectorAll('[data-tree-node]')].filter(x=>!x.dataset.treeNode.includes('#'))) {
    const node=link.closest('li')?.parentElement?.closest('li,.tree-branch');
    if (!node) continue;
    const parent=node.querySelector('[data-tree-node]');
    const dir=link.dataset.treeNode;
    // Anchor nodes are site-map groupings; course chapters point to the course itself.
    const rawParent = parent.dataset.treeNode.includes('#') ? parent.dataset.treeNode.split('#')[0] : parent.dataset.treeNode;
    const expected = new URL('../'+rawParent,'https://math.test/project/sitemap/');
    const absolute = new URL('https://math.test/project/'+dir);
    const crumbs = [...page(dir+'index.html').querySelectorAll('.course-crumb a')];
    assert.ok(crumbs.some(a=>new URL(a.getAttribute('href'),absolute).pathname===expected.pathname), dir);
  }
});

test('each Grade 1 distribution gives both the CDF and the PMF or density', () => {
  const doc=page('statistics/probability/index.html');
  const formulas=[...doc.querySelectorAll('#guide .distribution-formulas')];
  assert.equal(formulas.length,21);
  for (const f of formulas) {
    assert.equal(f.querySelectorAll('.equation[data-tex]').length,2);
    assert.match(f.textContent,/累積分布関数/);
    assert.match(f.textContent,/確率(密度)?関数/);
  }
});

test('all Grade 1 and Pre-1 main topics have an embedded MP4 and narration transcript', () => {
  const paths=[...chapters.map(lessonPath),...pre.map(c=>'statistics/pre-1/'+c+'/')];
  const expected = new Set();
  for (const path of paths) {
    const doc=page(path+'index.html');
    for (const s of doc.querySelectorAll('main > section[id]:not(#video)')) {
      // Chapter-wide decision charts are reference aids, not separate video lessons.
      if ((path==='statistics/grade-1/estimation/' && s.id==='estimation-flow') ||
          (path==='statistics/grade-1/testing/' && s.id==='testing-flow')) {
        assert.ok(s.classList.contains('choice-section'),path+'#'+s.id);
        assert.ok(s.querySelector('h2'),path+'#'+s.id);
        continue;
      }
      const videos=[...s.children].filter(el=>el.classList.contains('topic-film'));
      assert.equal(videos.length,1,path+'#'+s.id);
      if (path==='statistics/probability/' && s.id==='guide') {
        for (const dist of s.querySelectorAll('#guide > details[id]')) {
          assert.equal([...dist.children].filter(el=>el.classList.contains('topic-film')).length,1,dist.id);
        }
      }
    }
    for (const f of doc.querySelectorAll('.topic-film')) {
      const v=f.querySelector('video[controls][playsinline][preload="none"]:not([autoplay])');
      assert.ok(v,path);
      const src=path+v.querySelector('source[type="video/mp4"]').getAttribute('src');
      assert.ok(!expected.has(src),src);
      assert.ok(existsSync(join(root,src)),src);
      assert.ok(statSync(join(root,src)).size>4000,src);
      assert.ok(readFileSync(join(root,src)).includes(Buffer.from('mp4a')), src+' must include narration audio');
      assert.equal(f.querySelectorAll('.film-transcript li').length,longform.get(src)?.transcript.length??3,src);
      expected.add(src);
    }
  }
  assert.deepEqual([...expected].sort(),video.map(x=>x.path).sort());
});

test('the Grade 1 section menus use the same topic names as the lesson headings', () => {
  const pages = [...chapters.map(lessonPath), ...pre.map(c => 'statistics/pre-1/'+c+'/')];
  const unnumber = s => s.trim().replace(/^\d+(?:\.\d+)?(?:[.　 ]+)/,'');
  for (const path of pages) {
    const doc = page(path+'index.html');
    const jump = [...doc.querySelectorAll('#chapter-select option[value]:not([value=""]), .tree-toc a[href^="#"]')];
    assert.ok(jump.length > 0, path);
    for (const link of jump) {
      const id = link.getAttribute('value') || link.getAttribute('href').slice(1);
      assert.equal(unnumber(link.textContent), unnumber(doc.getElementById(id).querySelector('h2').textContent), path+'#'+id);
    }
  }
  const doc = page('statistics/probability/index.html');
  assert.equal(doc.querySelector('#events h2').textContent,'2. 事象と条件付き確率');
});
