const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const root=path.join(__dirname,'..');
const read=p=>readFileSync(path.join(root,p));
const legacy=JSON.parse(read('statistics/grade-1/video-scripts.json'));
const clips=JSON.parse(read('statistics/grade-1/video-lessons.json'));
const byPath=new Map(clips.map(z=>[z.path,z]));
const opener='statistics/pre-1/probability/media/binomial-two-limits.mp4';
const hash=buf=>createHash('sha256').update(buf).digest('hex');
const text=s=>s.replace(/\s/g,'');
function parseVtt(file){
  const s=read(file).toString();
  assert.match(s,/^WEBVTT(?:\r)?\n/);
  const time=(x)=>x.split(':').map(Number).reduce((a,b)=>a*60+b);
  let end=0;
  return s.trim().split(/\r?\n\r?\n/).slice(1).map(j=>{
    const [range,...rows]=j.split(/\r?\n/);
    const [a,b]=range.split(' --> ').map(time);
    assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&a>=end&&a<b,`${file}: ${range}`);
    end=b;return [a,b,rows.join('\n')];
  });
}
function verifyTrack(video,dir,k){
  const track=video.querySelector('track[kind=captions][srclang=ja]');
  assert.ok(track?.getAttribute('label'),k);
  const vtt=path.posix.join(dir,track.getAttribute('src'));
  assert.equal(vtt,k.replace(/\.mp4$/,'.ja.vtt'));
  return vtt;
}
function newMedia(z,vtt,transcript){
    assert.ok(z.durationSeconds>=60 && z.durationSeconds<=300,z.path);
    assert.ok(Math.abs(z.durationAudioSeconds-z.durationSeconds)<0.002,z.path);
    assert.ok(z.sceneTitles.length>=4 && z.transcript.length>=8,z.path);
    assert.equal(hash(read(z.path)),z.sha256,z.path);
    assert.equal(hash(read(vtt)),z.captionSha256,vtt);
    assert.equal(z.voiceCredit,'VOICEVOX Nemo',z.path);
    const v=parseVtt(vtt);
    assert.equal(v.length,z.cues.length,z.path);
    for (let i=0;i<v.length;i++){
        assert.ok(Math.abs(v[i][0]-z.cues[i][0])<.0005 && Math.abs(v[i][1]-z.cues[i][1])<.0005,z.path);
        assert.equal(v[i][2],z.cues[i][2],z.path);
        assert.ok(v[i][2].split('\n').length<=2,z.path);
    }
    assert.equal(v.map(x=>text(x[2])).join(''),z.transcript.map(text).join(''),z.path);
    assert.ok(v.at(-1)[1]<=z.durationSeconds+.002,z.path);
    assert.deepEqual(transcript,z.transcript,z.path);
}
test('all expected longer videos retain original URLs and each local 125-asset candidate proves captions and checksums',()=>{
    const expected=new Set([...legacy.map(z=>z.path),opener]);
    assert.equal(expected.size,125);
    assert.equal(byPath.size,clips.length);
    if(process.env.STAT_LONGFORM_SCOPE==='probability'){
       assert.equal(clips.length,31);
       assert.ok(clips.every(z=>z.path.startsWith('statistics/probability/media/')||z.path===opener));
    }else assert.equal(clips.length,expected.size);
    for(const z of clips)assert.ok(expected.has(z.path),z.path);
});
test('the 124 Grade 1 embedded video cards keep stable paths, label credit, and provide complete spoken transcript',()=>{
  const pages=new Map();
  for(const x of legacy){
     const d=path.posix.dirname(path.posix.dirname(x.path));
     if(!pages.has(d))pages.set(d,new JSDOM(read(d+'/index.html').toString()));
     const dom=pages.get(d);
     const source=[...dom.window.document.querySelectorAll('.topic-film video > source[type="video/mp4"]')]
       .find(s=>path.posix.join(d,s.getAttribute('src'))===x.path);
     assert.ok(source,x.path);
     const v=source.parentElement, film=source.closest('.topic-film');
     const z=byPath.get(x.path);
     assert.ok(v.matches('[controls][playsinline][preload="none"]:not([autoplay])'),x.path);
     assert.equal(film.querySelector('.film-file a').getAttribute('href'),source.getAttribute('src'),x.path);
     assert.ok(film.querySelector('.film-file').textContent.includes('VOICEVOX Nemo'),x.path);
     assert.ok(read(x.path).includes(Buffer.from('VOICEVOX Nemo')),x.path);
     const vtt=verifyTrack(v,d,x.path);
     const transcript=[...film.querySelectorAll('.film-transcript li')].map(z=>z.textContent);
     if(z) {
       newMedia(z,vtt,transcript);
       const chapters=[...film.querySelectorAll('.film-chapters a')];
       assert.equal(chapters.length,z.chapters?.length||0,z.path);
       if(chapters.length) {
         assert.equal(z.chapters[0].start,0);
         for (let i=0;i<chapters.length;i++) {
           const [rel,t]=chapters[i].getAttribute('href').split('#t=');
           assert.equal(rel,source.getAttribute('src'),z.path);
           assert.ok(Math.abs(Number(t)-z.chapters[i].start)<0.001,z.path);
           assert.ok(chapters[i].textContent.includes(z.chapters[i].title),z.path);
         }
       }
     }
     else{
       const expected=x.scenes.map(z=>z[1]);
       assert.deepEqual(parseVtt(vtt).map(z=>z[2]),expected,x.path);
       assert.deepEqual(transcript,expected,x.path);
     }
  }
  for(const dom of pages.values())dom.window.close();
});
test('expanded introduction keeps the original link and caption track, with accessible worked calculations',()=>{
  const d='statistics/pre-1/probability',dom=new JSDOM(read(d+'/index.html').toString());
  try{
    const doc=dom.window.document;
    const fig=doc.querySelector('#video.lesson-video'),vid=fig.querySelector('video');
    assert.ok(fig.querySelector('figcaption').textContent.includes('VOICEVOX Nemo'));
    assert.equal(path.posix.join(d,vid.querySelector('source').getAttribute('src')),opener);
    assert.equal(path.posix.join(d,fig.querySelector('figcaption a').getAttribute('href')),opener);
    const details=doc.getElementById(vid.getAttribute('aria-details'));
    assert.match(details.textContent,/連続修正/);
    assert.match(details.textContent,/0\.125633/);
    assert.match(details.textContent,/0\.1353/);
    const z=byPath.get(opener);
    assert.ok(z,opener);
    newMedia(z,verifyTrack(vid,d,opener),[...details.querySelectorAll('.film-spoken-lines li')].map(t=>t.textContent));
  }finally{dom.window.close();}
});
