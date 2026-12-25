// 讀寫作業與單字卡的 Markdown。只改動需要改的那幾行，其他內容原封不動。
(function (root) {
  'use strict';

  const FIELD = /^- ([^:：]+)[:：]\s*(.*)$/;

  function toLines(text) {
    return String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  }

  function unquote(value) {
    const v = value.trim();
    if (v.length > 1 && v.startsWith('"') && v.endsWith('"')) {
      try { return JSON.parse(v); } catch (e) { return v.slice(1, -1); }
    }
    if (v.length > 1 && v.startsWith("'") && v.endsWith("'")) {
      return v.slice(1, -1).replace(/''/g, "'");
    }
    return v;
  }

  function quote(value) {
    const v = oneLine(value);
    return /^[\s\-?¿¡!&*%@`|>]|[:#[\]{}"',]|\s$/.test(v) ? JSON.stringify(v) : v;
  }

  function oneLine(value) {
    return String(value).replace(/\s*[\r\n]+\s*/g, ' ').trim();
  }

  // 行號結構：frontmatter → ## 區段 → ### 項目 → - 欄位: 值
  function scan(text) {
    const lines = toLines(text);
    const meta = {};
    const metaLines = {};
    let metaEnd = -1;
    let i = 0;
    if (lines[0].trim() === '---') {
      const close = lines.findIndex((l, n) => n > 0 && l.trim() === '---');
      if (close > 0) {
        metaEnd = close;
        for (let n = 1; n < close; n++) {
          const m = lines[n].match(/^([^\s:：#][^:：]*)[:：]\s*(.*)$/);
          if (m) { meta[m[1].trim()] = unquote(m[2]); metaLines[m[1].trim()] = n; }
        }
        i = close + 1;
      }
    }
    const sections = [];
    let section = null;
    let item = null;
    let title = '';
    let fenced = false;
    for (; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*```/.test(line)) { fenced = !fenced; continue; }
      if (fenced) continue;
      if (/^# /.test(line) && !title) { title = line.slice(2).trim(); continue; }
      if (/^## /.test(line)) {
        if (item) item.end = i;
        if (section) section.end = i;
        item = null;
        section = { name: line.slice(3).trim(), start: i, end: lines.length, items: [] };
        sections.push(section);
        continue;
      }
      if (/^### /.test(line) && section) {
        if (item) item.end = i;
        item = { name: line.slice(4).trim(), start: i, end: lines.length, fields: {}, fieldLines: {} };
        section.items.push(item);
        continue;
      }
      const m = item && line.match(FIELD);
      if (m) { item.fields[m[1].trim()] = m[2].trim(); item.fieldLines[m[1].trim()] = i; }
    }
    return { lines, meta, metaLines, metaEnd, title, sections };
  }

  function findSection(doc, name) {
    return doc.sections.find((s) => s.name === name);
  }

  function sectionBody(doc, name) {
    const s = findSection(doc, name);
    return s ? doc.lines.slice(s.start + 1, s.end).join('\n').trim() : '';
  }

  function stripFence(body) {
    const m = body.match(/```[^\n]*\n([\s\S]*?)\n```/);
    return (m ? m[1] : body).trim();
  }

  function stripQuote(body) {
    return body.split('\n').map((l) => l.replace(/^> ?/, '')).join('\n').trim();
  }

  const splitList = (v) => (v || '').split(/\s+\/\s+/).map((x) => x.trim()).filter(Boolean);
  const splitAnswers = (v) => (v || '').split('|').map((x) => x.trim()).filter(Boolean);

  // 閱讀短文：段落用 | 隔開，沒有內文就是 null。AI 有時會把段落分行寫，也一起讀進來
  function parseReading(doc, item) {
    if (!item) return null;
    const read = (key) => {
      if (!(key in item.fieldLines)) return [];
      const rest = doc.lines.slice(item.fieldLines[key] + 1, item.end);
      const stop = rest.findIndex((l) => FIELD.test(l));
      const more = (stop < 0 ? rest : rest.slice(0, stop)).map((l) => l.replace(/^\s*>?\s*/, ''));
      return [item.fields[key], ...more].flatMap(splitAnswers);
    };
    const paragraphs = read('內文');
    return paragraphs.length ? { title: item.name, paragraphs, translation: read('翻譯') } : null;
  }

  function parseHomework(text) {
    const doc = scan(text);
    const items = (name) => (findSection(doc, name) || { items: [] }).items;
    const KNOWN_VERB = ['意思', '重點', '例句', '例句翻譯'];
    const tensesOf = (v) => Object.entries(v.fields)
      .filter(([k]) => !KNOWN_VERB.includes(k))
      .map(([name, forms]) => ({ name, forms: splitList(forms) }))
      .filter((t) => t.forms.length === 6);
    return {
      meta: doc.meta,
      title: doc.title,
      words: items('單字').map((w) => ({
        word: w.name, meaning: w.fields['意思'] || '',
        example: w.fields['例句'] || '', exampleZh: w.fields['例句翻譯'] || '',
      })),
      verbs: items('動詞').map((v) => ({
        verb: v.name, meaning: v.fields['意思'] || '', focus: v.fields['重點'] || '',
        example: v.fields['例句'] || '', exampleZh: v.fields['例句翻譯'] || '',
        tenses: tensesOf(v),
      })),
      tables: items('變化表').map((v) => ({ verb: v.name, tenses: tensesOf(v) })), // 只給動詞頁練習，不進課程
      questions: items('題目').map((q) => ({
        id: q.name, type: q.fields['類型'] || '填空', block: q.fields['區塊'] || '新內容',
        source: q.fields['來源'] || '', tense: q.fields['時態'] || '',
        prompt: q.fields['題目'] || '', hint: q.fields['提示'] || '',
        options: splitList(q.fields['選項']), answers: splitAnswers(q.fields['答案']),
        note: q.fields['解說'] || '',
        mine: q.fields['我的答案'] || '', result: q.fields['結果'] || '',
      })),
      reading: parseReading(doc, items('閱讀')[0]),
      speaking: stripFence(sectionBody(doc, '口說提示詞')),
      speakingNotes: stripQuote(sectionBody(doc, '口說錯誤整理')),
    };
  }

  // 跟讀用的句子：今天動詞和單字的例句，剛學過、也有翻譯
  const MAX_SHADOW = 6;
  function shadowLines(hw) {
    const seen = new Set();
    return [...hw.verbs, ...hw.words]
      .filter((x) => x.example && !seen.has(x.example) && seen.add(x.example))
      .slice(0, MAX_SHADOW)
      .map((x) => ({ text: x.example, zh: x.exampleZh }));
  }

  function setField(text, sectionName, itemName, key, value) {
    const doc = scan(text);
    const section = findSection(doc, sectionName);
    const item = section && section.items.find((x) => x.name === itemName);
    if (!item) throw new Error(`找不到「${sectionName}」的「${itemName}」`);
    const line = `- ${key}: ${oneLine(value)}`;
    if (key in item.fieldLines) {
      doc.lines[item.fieldLines[key]] = line;
    } else {
      const last = Math.max(item.start, ...Object.values(item.fieldLines));
      doc.lines.splice(last + 1, 0, line);
    }
    return doc.lines.join('\n');
  }

  function setMeta(text, key, value) {
    const doc = scan(text);
    const line = `${key}: ${quote(value)}`;
    if (key in doc.metaLines) doc.lines[doc.metaLines[key]] = line;
    else if (doc.metaEnd > 0) doc.lines.splice(doc.metaEnd, 0, line);
    else return `---\n${line}\n---\n${doc.lines.join('\n')}`;
    return doc.lines.join('\n');
  }

  // 內容一律用引用格式存，貼進來的文字就算有標題也不會打亂結構
  function setQuotedSection(text, name, body) {
    const doc = scan(text);
    const quoted = toLines(body.trim()).map((l) => (l ? `> ${l}` : '>'));
    const s = findSection(doc, name);
    if (s) {
      doc.lines.splice(s.start + 1, s.end - s.start - 1, '', ...quoted, '');
      return doc.lines.join('\n');
    }
    return `${doc.lines.join('\n').trimEnd()}\n\n## ${name}\n\n${quoted.join('\n')}\n`;
  }

  // 兩份同一天的作業合併：以 remote 為底，補上 local 才有的作答，不覆蓋 remote 已有的答案
  function mergeAnswers(remote, local) {
    const theirs = parseHomework(remote);
    const ours = parseHomework(local);
    let text = remote;
    ours.questions.filter((q) => q.result).forEach((q) => {
      const same = theirs.questions.find((x) => x.id === q.id && x.prompt === q.prompt);
      if (!same || same.result) return;
      text = setField(text, '題目', q.id, '我的答案', q.mine);
      text = setField(text, '題目', q.id, '結果', q.result);
    });
    if (ours.speakingNotes && !theirs.speakingNotes) text = setQuotedSection(text, '口說錯誤整理', ours.speakingNotes);
    const order = ['未開始', '進行中', '完成'];
    if (order.indexOf(ours.meta['狀態']) > order.indexOf(theirs.meta['狀態'])) text = setMeta(text, '狀態', ours.meta['狀態']);
    if (ours.meta['複習已更新'] === '是' && theirs.meta['複習已更新'] !== '是') text = setMeta(text, '複習已更新', '是');
    return text;
  }

  const api = { mergeAnswers, scan, parseHomework, shadowLines, setField, setMeta, setQuotedSection };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Markdown = api;
})(typeof window !== 'undefined' ? window : globalThis);
