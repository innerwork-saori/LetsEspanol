// 間隔複習：答對拉長間隔，答錯隔天再出現，漏重音則維持原間隔。
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Markdown = node ? require('./markdown.js') : root.Markdown;
  const { RESULT } = node ? require('./grading.js') : root.Grading;

  const STEPS = [1, 3, 7, 14, 30, 60];
  const pad = (n) => String(n).padStart(2, '0');

  function dateString(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function addDays(date, days) {
    const [y, m, d] = date.split('-').map(Number);
    return dateString(new Date(y, m - 1, d + days));
  }

  // 一天最多 3 份作業：日期.md、日期-2.md、日期-3.md
  const MAX_PER_DAY = 3;
  const homeworkPath = (name) => `作業/${name.slice(0, 4)}/${name.slice(5, 7)}/${name}.md`;
  const partOf = (name) => Number(name.slice(11)) || 1;

  function newestHomework(paths, date) {
    for (let part = MAX_PER_DAY; part > 0; part--) {
      const path = homeworkPath(part > 1 ? `${date}-${part}` : date);
      if (paths.includes(path)) return path;
    }
    return null;
  }

  // 新作業還沒出現時，可以接著做昨天最新的那份。批改過的就不再接，之後寫的造句不會有人改
  function yesterdayHomework(paths, feedback, date) {
    const path = newestHomework(paths, addDays(date, -1));
    return path && !feedback.includes(`批改/${path.split('/').pop()}`) ? path : null;
  }

  function nextInterval(current, outcome) {
    if (outcome === 'wrong') return 1;
    if (outcome === 'accent' || outcome === 'new') return Math.max(1, current);
    return STEPS.find((s) => s > current) || STEPS[STEPS.length - 1];
  }

  function cardPath(kind, name) {
    return `${kind}/${name.normalize('NFC').replace(/[\\/:*?"<>|]/g, '').trim()}.md`;
  }

  // 一份作業 → 每張卡當天的表現。同一個字考好幾題時，取最差的結果。
  function summarize(homework) {
    const cards = new Map();
    const touch = (kind, name, info) => {
      const path = cardPath(kind, name);
      if (!cards.has(path)) {
        cards.set(path, { path, kind, name, outcome: 'new', right: 0, wrong: 0, tenses: {}, info: {} });
      }
      Object.assign(cards.get(path).info, info);
      return cards.get(path);
    };
    homework.words.forEach((w) => touch('單字', w.word, { 意思: w.meaning, 例句: w.example, 例句翻譯: w.exampleZh }));
    homework.verbs.forEach((v) => touch('動詞', v.verb, { 意思: v.meaning, 重點: v.focus }));
    const rank = { new: 0, right: 1, accent: 2, wrong: 3 };
    homework.questions.forEach((q) => {
      if (!q.source || !q.result || q.result === RESULT.pending) return;
      const isVerb = q.type === '動詞變化' || homework.verbs.some((v) => v.verb === q.source);
      const card = touch(isVerb ? '動詞' : '單字', q.source, {});
      const outcome = q.result === RESULT.right ? 'right' : q.result === RESULT.accent ? 'accent' : 'wrong';
      if (rank[outcome] > rank[card.outcome]) card.outcome = outcome;
      const ok = outcome !== 'wrong';
      card[ok ? 'right' : 'wrong'] += 1;
      if (q.tense) {
        const t = card.tenses[q.tense] || (card.tenses[q.tense] = { right: 0, wrong: 0 });
        t[ok ? 'right' : 'wrong'] += 1;
      }
    });
    return [...cards.values()];
  }

  const TENSES = ['現在式', '現在完成式', '簡單過去式', '過去未完成式', '未來式', '條件式', '命令式', '虛擬式現在式'];

  // 一個動詞在歷次作業出現過的變化表（教過的，加上「變化表」附的）。同一個時態用最新的一份。homeworks 由舊到新。
  function verbLessons(homeworks, name) {
    const path = cardPath('動詞', name);
    const out = { meaning: '', focus: '', example: '', exampleZh: '', tenses: [] };
    const tenses = new Map();
    homeworks.flatMap((hw) => [...hw.tables, ...hw.verbs]).filter((v) => cardPath('動詞', v.verb) === path).forEach((v) => {
      ['meaning', 'focus', 'example', 'exampleZh'].forEach((k) => { if (v[k]) out[k] = v[k]; });
      v.tenses.forEach((t) => tenses.set(t.name, t));
    });
    const order = (t) => (TENSES.includes(t.name) ? TENSES.indexOf(t.name) : TENSES.length);
    out.tenses = [...tenses.values()].sort((a, b) => order(a) - order(b));
    return out;
  }

  // 回傳更新後的卡片內容。同一天重複套用不會重複計算。
  function updateCard(existing, card, date) {
    let text = existing || `---\n類型: ${card.kind}\n---\n\n# ${card.name}\n`;
    const { meta } = Markdown.scan(text);
    if (meta['上次複習'] === date) return text;
    const num = (k) => Number(meta[k]) || 0;
    const set = (k, v) => { text = Markdown.setMeta(text, k, v); };
    Object.entries(card.info).forEach(([k, v]) => { if (v && !meta[k]) set(k, v); });
    const interval = nextInterval(num('間隔天數'), card.outcome);
    set('間隔天數', interval);
    set('上次複習', date);
    set('下次複習', addDays(date, interval));
    set('答對', num('答對') + card.right);
    set('答錯', num('答錯') + card.wrong);
    Object.entries(card.tenses).forEach(([tense, t]) => {
      set(`${tense}_答對`, num(`${tense}_答對`) + t.right);
      set(`${tense}_答錯`, num(`${tense}_答錯`) + t.wrong);
    });
    return text;
  }

  // 複習清單：把所有卡片的到期日集中在一份檔案，出題的 AI 不用逐張打開
  const COLUMNS = ['種類', '名稱', '意思', '下次複習', '間隔天數', '答對', '答錯'];
  const cell = (v) => String(v || '').replace(/\|/g, '／').trim();

  function indexRow(path, text) {
    const { meta } = Markdown.scan(text);
    const [kind, ...rest] = path.split('/');
    return [kind, rest.join('/').replace(/\.md$/, ''), meta['意思'], meta['下次複習'], meta['間隔天數'], meta['答對'], meta['答錯']].map(cell);
  }

  function updateIndex(existing, rows) {
    const all = new Map();
    (existing || '').split(/\r?\n/).filter((l) => /^\| (單字|動詞) \|/.test(l))
      .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
      .concat(rows).forEach((r) => all.set(`${r[0]}/${r[1]}`, r));
    const sorted = [...all.values()].sort((a, b) => (a[3] + a[1] < b[3] + b[1] ? -1 : 1));
    const line = (r) => `| ${r.join(' | ')} |`;
    return `# 複習清單\n\n由網站自動更新，請不要手動修改。\n\n${[line(COLUMNS), line(COLUMNS.map(() => '---')), ...sorted.map(line)].join('\n')}\n`;
  }

  // 沒有「下次複習」的卡（例如在 Obsidian 手動新增的）視為該複習了
  const isDue = (meta, today) => !meta['下次複習'] || meta['下次複習'] <= today;

  const api = { TENSES, dateString, addDays, MAX_PER_DAY, homeworkPath, partOf, newestHomework, yesterdayHomework, nextInterval, cardPath, summarize, verbLessons, updateCard, indexRow, updateIndex, isDue };
  if (node) module.exports = api;
  else root.Review = api;
})(typeof window !== 'undefined' ? window : globalThis);
