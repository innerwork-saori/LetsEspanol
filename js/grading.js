// 批改：動詞變化看重音，其他題漏重音算對但提醒；ñ 是獨立字母，任何題型都不能寫成 n。
(function (root) {
  'use strict';

  const RESULT = { right: '對', accent: '對（注意重音）', wrong: '錯', pending: '待批改' };

  function normalize(s) {
    return String(s).normalize('NFC').toLowerCase()
      .replace(/[¿?¡!.,;:"“”«»…]/g, ' ')
      .replace(/[’`´]/g, "'")
      .replace(/\s+/g, ' ').trim();
  }

  function dropAccents(s) {
    return s.normalize('NFD').replace(/n\u0303/g, 'ñ')
      .replace(/[\u0300-\u036f]/g, '').normalize('NFC');
  }

  function grade(question, answer) {
    if (question.type === '造句') return RESULT.pending;
    const mine = normalize(answer);
    if (!mine) return RESULT.wrong;
    const accepted = question.answers.map(normalize);
    if (accepted.includes(mine)) return RESULT.right;
    if (question.type === '填空' && accepted.map(dropAccents).includes(dropAccents(mine))) {
      return RESULT.accent;
    }
    return RESULT.wrong;
  }

  // 動詞變化只錯在重音時，回饋要講清楚
  function onlyAccentWrong(question, answer) {
    const mine = normalize(answer);
    return question.type === '動詞變化' && !!mine &&
      !question.answers.map(normalize).includes(mine) &&
      question.answers.map(normalize).map(dropAccents).includes(dropAccents(mine));
  }

  const api = { RESULT, grade, onlyAccentWrong };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Grading = api;
})(typeof window !== 'undefined' ? window : globalThis);
