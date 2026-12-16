const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');

const chapter = fs.readFileSync(path.join(__dirname, '../statistics/probability/index.html'), 'utf8');
const doc = new JSDOM(chapter).window.document;

test('waiting time shows the original Poisson mass, its parameters, then the zero-count substitution', () => {
  const pmf = doc.querySelector('[data-formula-anchor="waiting-poisson-pmf"]');
  const instantiated = doc.querySelector('[data-formula-anchor="waiting-poisson-zero"]');
  assert.ok(pmf && instantiated);
  const generic = pmf.dataset.tex;
  assert.match(generic, /X\\sim\\operatorname\{Poi\}\(m\)/);
  assert.match(generic, /P\(X=k\)=\\frac\{e\^\{-m\}m\^k\}\{k!\}/);
  assert.match(generic, /m>0/);
  assert.match(generic, /k=0,1,2/);
  assert.equal(pmf.nextElementSibling.nextElementSibling, instantiated);
  const inputs = Array.from(pmf.nextElementSibling.querySelectorAll('[data-tex]'), x => x.dataset.tex);
  assert.ok(inputs.includes('X=N_t') && inputs.includes('m=\\lambda t') && inputs.includes('k=0'));
  assert.match(instantiated.dataset.tex, /P\(N_t=0\)/);
  assert.match(instantiated.dataset.tex, /\(\\lambda t\)\^0\}\{0!\}/);
  const boundary = instantiated.nextElementSibling;
  assert.match(boundary.textContent, /0分間の到着数は必ず0/);
  const limits = Array.from(boundary.querySelectorAll('[data-tex]'), x => x.dataset.tex);
  assert.ok(limits.includes('t=0') && limits.includes('P(T>0)=P(N_0=0)=1'));
});

test('dynamic probability calculations keep their original functions next to the active substitutions', () => {
  for (const [source, work, inputs] of [
    ['coin-source-formulas', 'coin-work', ['P(X=j)', '\\binom8j', 'F_X(k)', '\\sum_{j=0}^k']],
    ['wait-source-formulas', 'wait-work', ['f_T(t)', 'F_T(t)', 'S(t)', 'e^{-\\lambda t}']],
  ]) {
    const formula = doc.querySelector('[data-formula-anchor="' + source + '"]');
    assert.equal(formula.nextElementSibling.id, work);
    for (const input of inputs) assert.ok(formula.dataset.tex.includes(input), input);
  }
});
