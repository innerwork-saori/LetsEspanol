const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/markdown.js');
const G = require('../js/grading.js');
const R = require('../js/review.js');
const Sample = require('../js/sample-data.js');

const TODAY = '2026-12-31';
const files = new Map(Sample.build(TODAY, R.addDays));
const raw = files.get('作業/2026/12/2026-12-31.md');

test('範例作業解析完整', () => {
  const hw = M.parseHomework(raw);
  assert.equal(hw.words.length, 5);
  assert.equal(hw.verbs[0].tenses[0].forms.length, 6);
  assert.equal(hw.questions.length, 15);
  assert.match(hw.speaking, /^請跟我用西班牙文/);
  assert.ok(!hw.speaking.includes('```'));
  assert.ok(![...files.keys(), ...files.values()].some((t) => t.includes('{{')));
});

test('範例的每一題，標準答案都會被判對；選擇題答案在選項裡', () => {
  for (const q of M.parseHomework(raw).questions) {
    if (q.type === '造句') continue;
    assert.equal(G.grade(q, q.answers[0]), G.RESULT.right, q.id);
    if (q.type === '選擇') assert.ok(q.options.includes(q.answers[0]), q.id);
  }
});

test('跟讀句子：動詞和單字的例句，去掉重複和空白，最多 6 句', () => {
  const lines = M.shadowLines(M.parseHomework(raw));
  assert.equal(lines.length, 6);
  assert.ok(lines.every((l) => l.text && l.zh));
  const word = (example) => ({ example, exampleZh: '' });
  assert.deepEqual(M.shadowLines({ verbs: [word('a')], words: [word('a'), word(''), word('b')] }).map((l) => l.text), ['a', 'b']);
  assert.equal(M.shadowLines({ verbs: [], words: [...'abcdefgh'].map(word) }).length, 6);
  const placement = require('node:fs').readFileSync(`${__dirname}/../ai/placement-test.md`, 'utf8');
  assert.deepEqual(M.shadowLines(M.parseHomework(placement)), []);
});

test('閱讀：段落和翻譯分段，舊作業沒有短文，答題不影響複習卡片', () => {
  const hw = M.parseHomework(raw);
  assert.equal(hw.reading.title, 'Un mensaje de Lucía');
  assert.deepEqual([hw.reading.paragraphs.length, hw.reading.translation.length], [2, 2]);
  assert.equal(M.parseHomework(files.get('作業/2026/12/2026-12-30.md')).reading, null);
  const names = (text) => R.summarize(M.parseHomework(text)).map((c) => c.name);
  assert.deepEqual(names(M.setField(raw, '題目', '13', '結果', G.RESULT.wrong)), names(raw));
});

test('閱讀：AI 把段落分行寫也讀得到', () => {
  const read = (body) => M.parseHomework(`## 閱讀\n\n### Hola\n${body}\n\n## 題目\n\n### 1\n- 題目: a\n`).reading;
  const expected = { title: 'Hola', paragraphs: ['Uno.', 'Dos: tres.'], translation: ['一', '二'] };
  assert.deepEqual(read('- 內文: Uno. | Dos: tres.\n- 翻譯: 一 | 二'), expected);
  assert.deepEqual(read('- 內文: Uno.\n\n  Dos: tres.\n- 翻譯:\n  一\n  二'), expected);
  assert.deepEqual(read('- 內文:\n> Uno.\n>\n> Dos: tres.\n- 翻譯: 一 | 二'), expected);
  assert.equal(read('- 翻譯: 一'), null);
});

test('重音規則', () => {
  const fill = { type: '填空', answers: ['ración'] };
  const verb = { type: '動詞變化', answers: ['hablé'] };
  assert.equal(G.grade(fill, ' Racion. '), G.RESULT.accent);
  assert.equal(G.grade(verb, 'hable'), G.RESULT.wrong);
  assert.ok(G.onlyAccentWrong(verb, 'hable'));
  assert.ok(!G.onlyAccentWrong(verb, 'hablo'));
  assert.equal(G.grade(verb, 'hable\u0301'), G.RESULT.right);
  assert.equal(G.grade({ type: '填空', answers: ['año'] }, 'ano'), G.RESULT.wrong);
  assert.equal(G.grade(fill, ''), G.RESULT.wrong);
});

test('寫入答案只改那一題，其他行不變', () => {
  let t = M.setField(raw, '題目', '3', '我的答案', 'hablé\n## 壞標題');
  t = M.setField(t, '題目', '3', '結果', '對');
  t = M.setField(t, '題目', '3', '結果', '錯');
  const added = t.split('\n').filter((l) => !raw.split('\n').includes(l));
  assert.deepEqual(added, ['- 我的答案: hablé ## 壞標題', '- 結果: 錯']);
  assert.equal(M.parseHomework(t).questions.length, 15);
});

test('貼回的內容有標題或程式碼框也不會破壞結構', () => {
  const note = '## 題目\n### 1\n```\nHola';
  let t = M.setQuotedSection(raw, '口說錯誤整理', note);
  t = M.setQuotedSection(t, '口說錯誤整理', note);
  const hw = M.parseHomework(t);
  assert.equal(hw.speakingNotes, note);
  assert.equal(hw.questions.length, 15);
});

test('特殊字元的屬性值可以存回再讀出', () => {
  for (const v of ['¿Hay sitio: aquí?', '- a', '"x"', '一般文字', '# 井號']) {
    assert.equal(M.scan(M.setMeta('# 沒有屬性', '例句', v)).meta['例句'], v);
  }
  assert.equal(M.scan('---\r\n主題: 酒吧\r\n---\r\n').meta['主題'], '酒吧');
});

test('間隔複習', () => {
  assert.equal(R.nextInterval(0, 'right'), 1);
  assert.equal(R.nextInterval(3, 'right'), 7);
  assert.equal(R.nextInterval(60, 'right'), 60);
  assert.equal(R.nextInterval(14, 'wrong'), 1);
  assert.equal(R.nextInterval(7, 'accent'), 7);
  assert.equal(R.addDays('2026-12-31', 1), '2027-01-01');
  assert.ok(R.isDue({}, TODAY));
});

test('動詞的變化表：合併各時態，同一時態用最新的', () => {
  const hw = (verb, tense, forms) => M.parseHomework(`## 動詞\n\n### ${verb}\n- 意思: 住\n- ${tense}: ${forms}\n`);
  const list = [hw('vivir', '現在式', 'a / b / c / d / e / f'), hw('ir', '現在式', 'voy / vas / va / vamos / vais / van'),
    hw('vivir', '現在式', 'vivo / vives / vive / vivimos / vivís / viven'), hw('vivir', '未來式', 'viviré / vivirás / vivirá / viviremos / viviréis / vivirán')];
  const found = R.verbLessons(list, 'vivir');
  assert.deepEqual(found.tenses.map((t) => [t.name, t.forms[4]]), [['現在式', 'vivís'], ['未來式', 'viviréis']]);
  assert.equal(found.meaning, '住');
  assert.deepEqual(R.verbLessons(list, 'hablar').tenses, []);
  // 附的變化表只進動詞頁，不影響課程和複習
  const extra = M.parseHomework('## 變化表\n\n### vivir\n- 命令式: — / vive / viva / vivamos / vivid / vivan\n- 簡單過去式: viví / viviste / vivió / vivimos / vivisteis / vivieron\n');
  assert.deepEqual(R.verbLessons([...list, extra], 'vivir').tenses.map((t) => t.name), ['現在式', '簡單過去式', '未來式', '命令式']);
  assert.deepEqual([extra.verbs, R.summarize(extra)], [[], []]);
});

test('朗讀聲音：先選西班牙本土，避開機械聲，尊重使用者的選擇', () => {
  const S = require('../js/speech.js');
  const v = (name, lang, voiceURI = name) => ({ name, lang, voiceURI });
  const eddy = v('Eddy（西班牙文（西班牙））', 'es-ES', 'com.apple.eloquence.es-ES.Eddy');
  const monica = v('Mónica', 'es-ES', 'com.apple.voice.compact.es-ES.Monica');
  const paulina = v('Paulina', 'es-MX', 'com.apple.voice.premium.es-MX.Paulina');
  const better = v('Mónica', 'es_ES', 'com.apple.voice.enhanced.es-ES.Monica');
  const all = [eddy, v('Samantha', 'en-US'), paulina, monica];
  assert.equal(S.pickVoice(all), monica);
  assert.equal(S.pickVoice([...all, better]), better);
  assert.equal(S.pickVoice(all, S.idOf(paulina)), paulina);
  assert.equal(S.pickVoice(all, '已經移除的聲音'), monica);
  assert.equal(S.pickVoice([v('Samantha', 'en-US')]), undefined);
  assert.deepEqual(S.rankVoices(all), [monica, eddy, paulina]);
});

test('同一天多份作業：取最新的一份，不受其他日期影響', () => {
  const paths = ['2026-12-30-3', '2026-12-31', '2026-12-31-2'].map(R.homeworkPath);
  assert.equal(R.newestHomework(paths, TODAY), '作業/2026/12/2026-12-31-2.md');
  assert.equal(R.newestHomework([...paths, R.homeworkPath('2026-12-31-3')], TODAY), '作業/2026/12/2026-12-31-3.md');
  assert.equal(R.newestHomework(paths, '2027-01-01'), null);
  assert.deepEqual(['2026-12-31', '2026-12-31-2', '2026-12-31-3'].map(R.partOf), [1, 2, 3]);
});

test('跨過午夜：接著做昨天最新的一份，批改過或更早的不接', () => {
  const paths = ['2026-12-29', '2026-12-30', '2026-12-30-2'].map(R.homeworkPath);
  assert.equal(R.yesterdayHomework(paths, [], TODAY), R.homeworkPath('2026-12-30-2'));
  assert.equal(R.yesterdayHomework(paths, ['批改/2026-12-30.md'], TODAY), R.homeworkPath('2026-12-30-2'));
  assert.equal(R.yesterdayHomework(paths, ['批改/2026-12-30-2.md'], TODAY), null);
  assert.equal(R.yesterdayHomework(paths, [], '2027-01-01'), null);
  assert.equal(R.yesterdayHomework([R.homeworkPath('2026-12-31')], [], '2027-01-01'), R.homeworkPath('2026-12-31'));
});

test('作業結果更新卡片：取最差結果、重複套用不重複計算、保留自己的筆記', () => {
  let t = raw;
  const answer = (id, r) => { t = M.setField(t, '題目', id, '結果', r); };
  answer('9', G.RESULT.right); answer('10', G.RESULT.wrong); answer('6', G.RESULT.right);
  const cards = R.summarize(M.parseHomework(t));
  const pedir = cards.find((c) => c.name === 'pedir');
  assert.equal(pedir.outcome, 'wrong');
  assert.equal(pedir.path, '動詞/pedir.md');
  const once = R.updateCard(null, pedir, TODAY);
  assert.equal(R.updateCard(once, pedir, TODAY), once);
  assert.equal(M.scan(once).meta['現在式_答錯'], '1');
  const ir = cards.find((c) => c.name === 'ir');
  const updated = R.updateCard(files.get('動詞/ir.md') + '\n我的筆記', ir, TODAY);
  assert.equal(M.scan(updated).meta['下次複習'], '2027-01-14');
  assert.ok(updated.endsWith('我的筆記'));
  assert.ok(cards.some((c) => c.name === 'la caña' && c.outcome === 'new'));
});

test('複習清單：更新同一張卡、保留其他卡、依到期日排序', () => {
  const card = (due) => `---\n意思: a|b\n下次複習: ${due}\n間隔天數: 3\n---\n`;
  const first = R.updateIndex(null, [R.indexRow('單字/el móvil.md', card('2027-01-05')), R.indexRow('動詞/ir.md', card('2027-01-02'))]);
  const second = R.updateIndex(first, [R.indexRow('單字/el móvil.md', card('2027-01-01'))]);
  const rows = second.split('\n').filter((l) => /^\| (單字|動詞)/.test(l));
  assert.equal(rows.length, 2);
  assert.match(rows[0], /el móvil \| a／b \| 2027-01-01/);
});

test('出題規則裡的範例、程度測驗和試用作業都符合格式', () => {
  const fs = require('node:fs');
  const check = require('../tools/check-homework.js');
  assert.deepEqual(check(raw), []);
  assert.deepEqual(check(fs.readFileSync(`${__dirname}/../ai/placement-test.md`, 'utf8')), []);
  const rules = fs.readFileSync(`${__dirname}/../ai/rules.md`, 'utf8').replace(/\r\n/g, '\n');
  const example = rules.match(/## 作業檔的格式\n\n```markdown\n([\s\S]*?)\n```/)[1];
  assert.deepEqual(check(example), ['沒有口說提示詞'].filter(() => !M.parseHomework(example).speaking));
  assert.deepEqual(M.parseHomework(raw).verbs.map((v) => v.tenses.length), [1]);
  assert.match(check(raw.replace('voy / vas', 'voy')).join(), /變化表「ir」：不是 6 格/);
  assert.match(check(raw.replace('過去未完成式: iba', '不完全過去式: iba')).join(), /不認得的時態/);
  assert.match(check(raw.replace(/- 翻譯: .*/, '- 翻譯: 一段')).join(), /段數不同/);
  assert.match(check(raw.replace('¿Para qué escribe Lucía?', 'Lucía ___')).join(), /閱讀題不放空格/);
  assert.match(check(raw.replace(/## 閱讀[\s\S]*?(?=## 題目)/, '').replace('種類: 範例', '種類: 每日')).join(), /沒有閱讀短文.*沒有短文/);
  assert.ok(check(raw.replace('答案: Vale', '答案: Hola')).length);
});
