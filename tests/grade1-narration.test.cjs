const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..');
const load = (p) => readFileSync(path.join(root, p));
const scripts = JSON.parse(load('statistics/grade-1/video-scripts.json').toString());
const mediaCredit = 'VOICEVOX Nemo';
const openPath = 'statistics/pre-1/probability/media/binomial-two-limits.mp4';

function parseVtt(file) {
  const s = load(file).toString();
  assert.match(s, /^WEBVTT(?:\r)?\n/);
  const time = (x) => {
    const [h,m,se] = x.split(':').map(Number);
    return 3600*h + 60*m + se;
  };
  let previous = 0;
  return s.trim().split(/\r?\n\r?\n/).slice(1).map((j) => {
    const [range, ...text] = j.split(/\r?\n/);
    const times = range.split(' --> ').map(time);
    assert.ok(times.length === 2 && times[0] >= previous && times[0] < times[1], `${file}: ${range}`);
    previous = times[1];
    return text.join('\n');
  });
}

test('Grade 1 replacement movies, Japanese captions and spoken transcript stay together with visible voice credit', () => {
  assert.equal(new Set(scripts.map(s => s.path)).size, 124);
  const byLesson = new Map();
  for (const x of scripts) {
    const dir = path.posix.dirname(path.posix.dirname(x.path));
    if (!byLesson.has(dir)) byLesson.set(dir, []);
    byLesson.get(dir).push(x);
  }
  for (const [dir, entries] of byLesson) {
    const dom = new JSDOM(load(dir+'/index.html').toString());
    const doc = dom.window.document;
    try {
      for (const x of entries) {
        const source = [...doc.querySelectorAll('.topic-film video > source[type="video/mp4"]')].find(s => path.posix.join(dir, s.getAttribute('src')) === x.path);
        assert.ok(source, x.path);
        const video = source.parentElement;
        const film = video.closest('.topic-film');
        const credit = film.querySelector('.film-file')?.textContent || '';
        assert.ok(credit.includes(mediaCredit), `${x.path}: visible voice credit`);
        assert.ok(video.matches('[controls][playsinline][preload="none"]:not([autoplay])'), x.path);
        assert.equal(film.querySelector('.film-file a').getAttribute('href'), source.getAttribute('src'), x.path);
        assert.ok(load(x.path).includes(Buffer.from(mediaCredit)), `${x.path}: embedded voice credit`);
        const track = video.querySelector('track[kind="captions"][srclang="ja"]');
        assert.ok(track?.getAttribute('label'), x.path);
        const vtt = path.posix.join(dir,track.getAttribute('src'));
        assert.equal(vtt, x.path.replace(/\.mp4$/, '.ja.vtt'));
        const expected = x.scenes.map(a => a[1]);
        assert.deepEqual(parseVtt(vtt), expected, `${x.path}: captions follow revised spoken scenes`);
        assert.deepEqual([...film.querySelectorAll('.film-transcript li')].map(x => x.textContent), expected, `${x.path}: fallback transcript follows spoken scenes`);
      }
    } finally { dom.window.close(); }
  }
});

test('Animated probability introduction keeps its URL, nine Japanese captions, mathematical alternative and credit', () => {
  const d = 'statistics/pre-1/probability';
  const dom = new JSDOM(load(d+'/index.html').toString());
  try {
    const doc=dom.window.document;
    const figure=doc.querySelector('#video.lesson-video');
    assert.ok(figure.querySelector('figcaption').textContent.includes(mediaCredit));
    const vid=figure.querySelector('video');
    assert.equal(path.posix.join(d,vid.querySelector('source').getAttribute('src')),openPath);
    assert.equal(path.posix.join(d,figure.querySelector('figcaption a').getAttribute('href')),openPath);
    const vtt=path.posix.join(d,vid.querySelector('track[kind="captions"][srclang="ja"]').getAttribute('src'));
    assert.equal(vtt,openPath.replace(/\.mp4$/,'.ja.vtt'));
    assert.equal(parseVtt(vtt).length,9);
    assert.ok(load(openPath).includes(Buffer.from(mediaCredit)));
    assert.match(doc.getElementById(vid.getAttribute('aria-details')).textContent,/連続修正/);
  } finally { dom.window.close(); }
});
