// 檢查作業檔有沒有照格式。用法：node tools/check-homework.js 作業.md
const fs = require('fs');
const M = require('../js/markdown.js');
const G = require('../js/grading.js');
const { TENSES } = require('../js/review.js');

const TYPES = ['選擇', '填空', '動詞變化', '造句'];

function check(text) {
  const out = [];
  const hw = M.parseHomework(text);
  const doc = M.scan(text);
  const test = hw.meta['種類'] === '程度測驗';
  for (const k of ['日期', '種類', '主題', '程度', '狀態']) if (!hw.meta[k]) out.push(`缺少屬性「${k}」`);
  if (!hw.title) out.push('缺少標題');
  if (!hw.questions.length) out.push('沒有題目');
  const verbs = (doc.sections.find((s) => s.name === '動詞') || { items: [] }).items;
  if (hw.verbs.some((v) => !v.tenses.length) || verbs.length !== hw.verbs.length) out.push('動詞變化表不是 6 格');
  const tables = (doc.sections.find((s) => s.name === '變化表') || { items: [] }).items;
  tables.forEach((item, i) => {
    const bad = (m) => out.push(`變化表「${item.name}」：${m}`);
    const names = Object.keys(item.fields);
    if (!names.length) bad('沒有時態');
    names.filter((n) => !TENSES.includes(n)).forEach((n) => bad(`不認得的時態「${n}」`));
    if (hw.tables[i].tenses.length !== names.length) bad('不是 6 格');
  });
  const seen = new Set();
  hw.questions.forEach((q) => {
    const bad = (m) => out.push(`第 ${q.id} 題：${m}`);
    if (seen.has(q.id)) bad('題號重複');
    seen.add(q.id);
    if (!TYPES.includes(q.type)) bad(`不認得的類型「${q.type}」`);
    if (!q.answers.length) bad('沒有答案');
    if (q.type !== '造句' && (q.prompt.match(/_{3,}/g) || []).length !== 1) bad('空格不是剛好一個');
    if (q.type === '選擇' && !q.options.some((o) => G.grade(q, o) === G.RESULT.right)) bad('答案不在選項裡');
    if (q.type === '動詞變化' && !q.tense) bad('沒有時態');
    if (!test && !q.source) bad('沒有來源');
    if (q.mine || q.result) bad('出題時不該有作答');
  });
  if (!test && !hw.speaking) out.push('沒有口說提示詞');
  return out;
}

module.exports = check;
if (require.main === module) {
  const problems = check(fs.readFileSync(process.argv[2], 'utf8'));
  console.log(problems.length ? problems.join('\n') : '格式正確');
  process.exitCode = problems.length ? 1 : 0;
}
