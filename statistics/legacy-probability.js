// Preserve section links shared before the statistics hub was introduced.
(() => {
  'use strict';
  const legacy = new Set(["chapter-select", "counts", "binomial-lab", "coin-p", "coin-k", "mass-value", "mass", "step-value", "step", "coin-work", "binomial", "events", "inclusion", "waiting", "exponential-lab", "rate", "time", "density-value", "density", "cdf-value", "cdf", "wait-work", "hazard", "moments", "indicators", "geometric", "poisson", "gamma", "shape", "joint", "conditional", "partial", "transforms", "jacobian", "generating", "mgf", "approximation", "guide", "discrete", "uniform-discrete", "bernoulli", "binomial-guide", "hypergeometric", "geometric-guide", "poisson-guide", "negative-binomial", "multinomial", "continuous", "uniform", "normal", "exponential", "gamma-guide", "beta", "cauchy", "lognormal", "weibull", "logistic", "mvn", "sampling", "chi-square", "student", "fisher-f", "problems", "answer-1", "answer-2", "answer-3"]);
  const forward = () => {
    if (!legacy.has(location.hash.slice(1))) return;
    const target = new URL('probability/', location.href);
    target.search = location.search;
    target.hash = location.hash;
    location.replace(target.href);
  };
  window.addEventListener('hashchange', forward);
  forward();
})();
