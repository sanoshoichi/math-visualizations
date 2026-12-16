(() => {
  'use strict';

  const format = (value, digits = 2) => String(Number(value.toFixed(digits)));
  const setText = (parent, selector, text) => {
    parent.querySelector(selector).textContent = text;
  };

  function initLeverage(lab) {
    const input = lab.querySelector('#leverage-input');
    const svg = lab.querySelector('svg');
    const bar = lab.querySelector('[data-leverage-bar]');
    const label = lab.querySelector('[data-leverage-label]');

    // The learner changes only leverage; these hypothetical diagnostic inputs
    // do not vary with a new fit.
    const residual = 2;
    const coefficientCount = 3;
    const residualSD = 2;
    const xOrigin = 65;
    const unitsInPixels = 22;

    const update = () => {
      const h = Number(input.value);
      const oneMinusH = 1 - h;
      const deleted = residual / oneMinusH;
      const cook = h * residual ** 2 / (coefficientCount * residualSD ** 2 * oneMinusH ** 2);
      const hText = format(h, 1);
      const deletedText = format(deleted);
      const cookText = format(cook, 3);
      const width = deleted * unitsInPixels;

      input.setAttribute('aria-valuetext', 'てこ比 ' + hText);
      bar.setAttribute('width', String(width));
      // Keep the label inside the viewBox even at the longest bar.
      label.setAttribute('x', String(Math.min(289, xOrigin + width + 5)));
      label.textContent = deletedText;
      svg.setAttribute('aria-label', '残差は2 MPa。てこ比' + hText + 'の点を外した位置での予測誤差は約' + deletedText + ' MPa。');
      setText(lab, '[data-h]', hText);
      const deletedSign = Math.abs(Number(deletedText) - deleted) < 1e-10 ? '=' : '≈';
      setText(lab, '[data-deleted]', '除外した位置での誤差：2 ÷ (1 − ' + hText + ') ' + deletedSign + ' ' + deletedText + ' MPa');
      setText(lab, '[data-cook]', 'Cookの距離：' + hText + ' × 2² ÷ [3 × 2² × (1 − ' + hText + ')²] ≈ ' + cookText);
    };

    update();
    input.addEventListener('input', update);
    lab.querySelector('[data-control]').hidden = false;
  }

  function initROC(lab) {
    const input = lab.querySelector('#roc-input');
    const svg = lab.querySelector('svg');
    const point = lab.querySelector('[data-roc-point]');
    const table = lab.closest('section').querySelector('[data-roc-table]');
    const positiveScores = [0.9, 0.6];
    const negativeScores = [0.7, 0.1];
    const formatScores = scores => scores.length === 0 ? 'なし' : scores.join('・');

    const update = () => {
      const threshold = Number(input.value);
      const selectedPositives = positiveScores.filter(score => score >= threshold);
      const selectedNegatives = negativeScores.filter(score => score >= threshold);
      const tp = selectedPositives.length;
      const fn = positiveScores.length - tp;
      const fp = selectedNegatives.length;
      const tn = negativeScores.length - fp;
      const tpr = tp / positiveScores.length;
      const fpr = fp / negativeScores.length;
      const thresholdText = format(threshold, 1);

      for (const [key, count] of Object.entries({tp, fn, fp, tn})) {
        setText(table, '[data-roc-count="' + key + '"]', count + '（' + key.toUpperCase() + '）');
      }
      input.setAttribute('aria-valuetext', 'しきい値 ' + thresholdText);
      svg.setAttribute('aria-label', 'ROC曲線。しきい値' + thresholdText + 'では、偽陽性率' + fpr + '、真陽性率' + tpr + '。面積は0.75。');
      point.setAttribute('cx', String(45 + 208 * fpr));
      point.setAttribute('cy', String(164 - 140 * tpr));
      setText(lab, '[data-roc-threshold]', '● しきい値 ' + thresholdText);
      setText(lab, '[data-roc-selected]', '陽性と判定：真の陽性 ' + formatScores(selectedPositives) + '、真の陰性 ' + formatScores(selectedNegatives));
      setText(lab, '[data-roc-tpr]', '真陽性率：' + tp + ' ÷ (' + tp + ' + ' + fn + ') = ' + tpr);
      setText(lab, '[data-roc-fpr]', '偽陽性率：' + fp + ' ÷ (' + fp + ' + ' + tn + ') = ' + fpr);
    };

    update();
    input.addEventListener('input', update);
    lab.querySelector('[data-control]').hidden = false;
  }

  const init = () => {
    const leverage = document.querySelector('[data-model-lab="leverage"]');
    const roc = document.querySelector('[data-model-lab="roc"]');
    if (leverage) initLeverage(leverage);
    if (roc) initROC(roc);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
