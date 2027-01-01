(function () {
  'use strict';
  const box = Dropbox.create({
    appKey: window.DROPBOX_APP_KEY, storage: localStorage, session: sessionStorage, store: window.FileCache,
    fetch: (...args) => window.fetch(...args),
  });
  const DEMO = 'letsespanol:demo';
  let files = null; // LocalFiles（試用）或 box（Dropbox）
  const isDemo = () => files === window.LocalFiles;
  const { RESULT } = Grading;
  const app = document.getElementById('app');
  const PRONOUNS = ['yo', 'tú', 'él, ella, usted', 'nosotros', 'vosotros', 'ellos, ustedes'];
  const TASKS = { 選擇: '選出適合的字', 填空: '填入適合的字', 動詞變化: '填入正確的動詞變化', 造句: '用西班牙文寫一句' };

  // ---- 小工具 ----
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
    return el;
  }
  const es = (text, tag = 'span', cls) => h(tag, { lang: 'es', class: cls }, text);

  function svg(viewBox, inner) {
    const holder = document.createElement('template');
    holder.innerHTML = `<svg viewBox="${viewBox}" aria-hidden="true">${inner}</svg>`;
    return holder.content.firstChild;
  }
  // 清單裡點了會到下一頁的列，右邊放這個箭頭
  const nextArrow = () => h('span', { class: 'next-arrow' },
    svg('0 0 24 24', '<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>'));

  function shuffle(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // 頁面頂端的人行道
  const street = (cls = '') => h('div', { class: `street ${cls}`, 'aria-hidden': 'true' });

  let toastTimer;
  function toast(message) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = h('div', { class: 'toast', role: 'status' }, message);
    document.body.append(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 3500);
  }

  const say = (text, rate) => speak(text, () => toast('無法播放。請確認這台裝置有西班牙語音。'), rate);

  function playButton(text, label = `播放：${text}`) {
    return h('button', {
      class: 'play', type: 'button', 'aria-label': label,
      onclick: () => say(text),
    }, svg('0 0 24 24', '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'));
  }

  // 對錯圖示：頁首的四瓣花。答對盛開，漏重音頭上多一撇，答錯掉了一片花瓣
  function flowerIcon(result) {
    const wrong = result === RESULT.wrong;
    const petal = (x, y) => `<circle class="petal" cx="${x}" cy="${y}" r="7.5"/>`;
    const petals = petal(15, 17) + petal(15, 31) + petal(29, 17) + (wrong ? '' : petal(29, 31));
    const face = `<circle class="heart" cx="22" cy="24" r="9"/><circle class="eye" cx="18.8" cy="22.8" r="1.4"/><circle class="eye" cx="25.2" cy="22.8" r="1.4"/><path class="line" d="${wrong ? 'M19 28.6q3-3 6 0' : 'M18.6 26q3.4 4 6.8 0'}"/>`;
    const extra = wrong ? '<ellipse class="petal" cx="36.5" cy="38.5" rx="5.5" ry="3.4" transform="rotate(-14 36.5 38.5)"/>'
      : result === RESULT.accent ? '<path class="accent" d="M20.5 8.5 25 2.5"/>' : '';
    return h('span', { class: `flower ${wrong ? 'wrong' : 'right'}` },
      svg('0 0 44 44', `<g${wrong ? ' transform="rotate(-10 22 24)"' : ''}>${petals}${face}</g>${extra}`));
  }

  // 單獨出現的小花，要自己說出結果
  function resultFlower(result) {
    const flower = flowerIcon(result);
    flower.setAttribute('role', 'img');
    flower.setAttribute('aria-label', result);
    flower.title = result;
    if (result === RESULT.accent) flower.append(h('small', {}, '注意重音'));
    return flower;
  }

  // 結果框的標題：小花加文字
  const verdictTitle = (result, title) => h('div', { class: 'verdict-title' }, result !== RESULT.pending && flowerIcon(result), h('h2', {}, title));

  let viewId = 0;
  let onToday = false;
  function show(content, dock) {
    viewId += 1;
    onToday = false;
    app.replaceChildren(h('main', { class: 'page' }, content), dock || '');
    window.scrollTo(0, 0);
  }

  // 先顯示讀取中，讀完再換上內容；期間切到別頁就不再蓋回來。after 在成功後執行，重試成功也會執行。
  async function load(menu, build, after) {
    show(h('p', { class: 'loading', role: 'status' }, '讀取中…'), menu);
    const mine = viewId;
    try {
      const parts = await build();
      if (viewId !== mine) return;
      show(parts, menu);
    } catch (e) {
      console.error(e);
      if (viewId === mine) showProblem(e, () => load(menu, build, after), menu);
      return;
    }
    if (after) await after();
  }

  function showProblem(error, retry, menu) {
    if (error.kind === 'auth') { showWelcome('Dropbox 登入已失效。請重新登入，你的作業都還在。'); return; }
    show(h('div', { class: 'empty' },
      h('h1', { class: 'prompt zh' }, error.kind === 'network' ? '連不上 Dropbox' : '讀不到資料'),
      h('p', { class: 'hint' }, error.kind === 'network' ? '請確認網路連線，再試一次。' : `Dropbox 回報：${error.message.slice(0, 160)}`),
      h('div', { class: 'stack' }, h('button', { class: 'btn main', type: 'button', onclick: retry }, '再試一次'))), menu);
  }

  const dock = (...buttons) => h('div', { class: 'dock' }, h('div', {}, buttons));

  const today = () => Review.dateString(new Date());
  const { homeworkPath, partOf } = Review;
  const dateOf = (path) => path.split('/').pop().replace('.md', ''); // 同一天的第二、三份是「日期-2」「日期-3」
  const isTest = (hw) => hw.meta['種類'] === '程度測驗';
  function niceDate(date) {
    const [y, m, d] = date.split('-').map(Number);
    return new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(y, m - 1, d));
  }
  const niceName = (name) => niceDate(name) + (partOf(name) > 1 ? `（第 ${partOf(name)} 份）` : '');

  // ---- 作業流程：複習 → 單字 → 動詞 → 新題目 → 閱讀 → 跟讀 → 口說 ----
  let lesson = null; // { path, date, text, hw, steps, index }

  function buildSteps(hw) {
    const lines = Markdown.shadowLines(hw);
    const blockOf = (q) => (['複習', '閱讀'].includes(q.block) ? q.block : '新內容');
    const ask = (block) => hw.questions.filter((q) => blockOf(q) === block)
      .map((q) => ({ kind: 'question', id: q.id }));
    return [
      ...ask('複習'),
      ...hw.words.map((word) => ({ kind: 'word', word })),
      ...hw.verbs.map((verb) => ({ kind: 'verb', verb })),
      ...ask('新內容'),
      ...(hw.reading ? [{ kind: 'reading' }] : []),
      ...ask('閱讀'),
      ...(lines.length ? [{ kind: 'shadow', lines }] : []),
      ...(hw.speaking ? [{ kind: 'speaking' }] : []),
    ];
  }

  // 接續上次進度：回到第一題還沒答的；題目前面有單字、動詞卡或短文就從那裡開始
  function resumeIndex(hw, steps) {
    if (hw.meta['狀態'] === '完成') return steps.length;
    const done = new Set(hw.questions.filter((q) => q.result).map((q) => q.id));
    const isOpen = (s) => s.kind === 'question' && !done.has(s.id);
    let i = steps.findIndex(isOpen);
    if (i < 0) {
      const last = steps.map((s) => s.kind).lastIndexOf('question');
      return done.size ? last + 1 : 0;
    }
    while (i > 0 && ['word', 'verb', 'reading'].includes(steps[i - 1].kind)) i -= 1;
    return i;
  }

  async function openLesson(path) {
    const text = await files.read(path);
    if (!text) return null;
    const hw = Markdown.parseHomework(text);
    const steps = buildSteps(hw);
    return { path, date: dateOf(path).slice(0, 10), text, hw, steps, index: resumeIndex(hw, steps) };
  }

  // 今天最新的一份：做完測驗當天，或使用者要求「再來一份」時，會有好幾份
  const newestToday = async () => Review.newestHomework(await files.list('作業'), today());

  // 昨天做到一半、還沒批改的作業。過了午夜到新作業出現之前都能接著做
  async function openUnfinished(homeworks, feedbacks) {
    const path = Review.yesterdayHomework(homeworks, feedbacks, today());
    const opened = path && await openLesson(path);
    return opened && opened.hw.meta['狀態'] === '進行中' && !isTest(opened.hw) ? opened : null;
  }
  const isLate = () => lesson.date !== today();
  const beforeSchedule = () => box.schedule === 'on' && new Date().getHours() < 6;

  // 還沒有測驗結果時，不論哪一天開始的測驗都接著做
  async function findTest() {
    if (await files.read('程度測驗結果.md')) return { graded: true };
    const tests = (await files.readAll('作業')).filter((f) => isTest(Markdown.parseHomework(f.text)));
    return { graded: false, path: tests.length ? tests[tests.length - 1].path : null };
  }

  // ---- 存檔：畫面立刻更新，背景寫入；沒存成功前在這台裝置留一份草稿 ----
  const draftPrefix = () => `letsespanol:draft:${files.id}:`;

  function setText(target, text) {
    target.text = text;
    target.hw = Markdown.parseHomework(text);
  }

  function commit(target, text) {
    setText(target, text);
    target.dirty = true;
    localStorage.setItem(draftPrefix() + target.path, text);
    pump(target).catch((e) => console.error(e));
  }

  // 同一份檔案一次只寫一個版本，寫入期間的新作答接著寫
  function pump(target) {
    target.saving = target.saving || (async () => {
      const key = draftPrefix() + target.path;
      try {
        while (target.dirty) {
          target.dirty = false;
          await writeMerged(target);
        }
        localStorage.removeItem(key);
        target.failed = false;
      } catch (e) {
        target.dirty = true;
        target.failed = true;
        throw e;
      } finally {
        target.saving = null;
        showSaveState(target);
      }
    })();
    return target.saving;
  }

  // 另一台裝置先改過時，讀回最新版本、合併後再寫
  async function writeMerged(target) {
    for (let attempt = 0; ; attempt++) {
      try { await files.write(target.path, target.text); return; } catch (e) {
        if (e.kind !== 'conflict' || attempt >= 3) throw e;
        const remote = await files.read(target.path);
        if (remote) setText(target, Markdown.mergeAnswers(remote, target.text));
      }
    }
  }

  const flush = (target) => (target && (target.dirty || target.saving) ? pump(target) : Promise.resolve());

  function showSaveState(target) {
    const el = document.getElementById('save-state');
    if (!el || target !== lesson) return;
    el.replaceChildren(...(target.failed ? ['還沒存到 Dropbox，作答先留在這台裝置。',
      h('button', { class: 'text-btn', type: 'button', onclick: () => pump(target).catch(() => toast('還是連不上，稍後再試。')) }, '再存一次')] : []));
  }

  // 補存上次沒寫成功的作答
  async function recoverDrafts() {
    const prefix = draftPrefix();
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith(prefix))) {
      const target = { path: key.slice(prefix.length) };
      const local = localStorage.getItem(key);
      const remote = await files.read(target.path);
      setText(target, remote ? Markdown.mergeAnswers(remote, local) : local);
      target.dirty = target.text !== remote;
      await pump(target);
    }
  }

  async function guarded(button, work) {
    const label = button.textContent;
    button.disabled = true;
    try { await work(); } catch (e) {
      console.error(e);
      toast(e.kind === 'auth' ? 'Dropbox 登入已失效。離開後重新登入，作答會保留。' : '沒有存到。請確認網路，再按一次。');
      button.disabled = false;
      button.textContent = label;
    }
  }

  function lessonTop() {
    queueMicrotask(() => showSaveState(lesson));
    return [h('div', { class: 'lesson-top' },
      h('button', { class: 'text-btn', type: 'button', onclick: showToday }, '離開'),
      Tiles.strip(lesson.steps.length, lesson.index)),
    h('div', { id: 'save-state', role: 'status' })];
  }

  function next() {
    const answered = (s) => s && s.kind === 'question' && lesson.hw.questions.find((q) => q.id === s.id).result;
    do lesson.index += 1; while (answered(lesson.steps[lesson.index])); // 另一台裝置答過的就跳過
    return showStep();
  }

  function showStep() {
    const step = lesson.steps[lesson.index];
    if (!step) return finish();
    const screens = { word: wordScreen, verb: verbScreen, reading: readingScreen, question: questionScreen, shadow: shadowScreen, speaking: speakingScreen };
    return screens[step.kind](step);
  }

  const nextButton = (label) => h('button', { class: 'btn main', type: 'button', onclick: next }, label);

  function exampleLine(spanish, chinese) {
    return spanish && h('div', { class: 'example' },
      h('div', {}, es(spanish, 'p'), chinese && h('p', {}, chinese)), playButton(spanish));
  }

  function wordScreen({ word }) {
    show([lessonTop(),
      h('p', { class: 'task' }, '新單字'),
      h('div', { class: 'word-head' }, es(word.word, 'h1'), playButton(word.word)),
      h('p', { class: 'meaning' }, word.meaning),
      exampleLine(word.example, word.exampleZh),
    ], dock(nextButton('記住了，下一個')));
  }

  const formsTable = (forms) => h('table', { class: 'forms' }, h('tbody', {}, forms.map((f, i) =>
    h('tr', {}, h('th', { scope: 'row', lang: 'es' }, PRONOUNS[i]), h('td', { lang: 'es' }, f)))));

  // 手機鍵盤不好打的字母。getInput 回傳要插入的輸入框
  const accentKeys = (letters, getInput) => h('div', { class: 'accents', role: 'group', 'aria-label': '插入特殊字母' },
    [...letters].map((ch) => h('button', {
      type: 'button', lang: 'es',
      onpointerdown: (e) => e.preventDefault(), // 保持鍵盤開著
      onclick: () => {
        const input = getInput();
        input.setRangeText(ch, input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input'));
      },
    }, ch)));

  function verbScreen({ verb }) {
    show([lessonTop(),
      h('p', { class: 'task' }, '今天的動詞'),
      h('div', { class: 'word-head' }, es(verb.verb, 'h1'), playButton(verb.verb)),
      h('p', { class: 'meaning' }, verb.meaning),
      h('p', { class: 'hint' }, verb.focus),
      verb.tenses.map((t) => h('section', { class: 'block' }, h('h2', {}, t.name), formsTable(t.forms))),
      exampleLine(verb.example, verb.exampleZh),
    ], dock(nextButton('開始練習')));
  }

  // ---- 閱讀：先讀短文，答題時可以打開回去看，全部答完才給翻譯 ----
  const passage = (reading) => h('div', { class: 'passage' }, reading.paragraphs.map((p, i) =>
    h('div', {}, es(p, 'p'), playButton(p, `播放第 ${i + 1} 段`))));
  const translation = (reading) => reading.translation.length > 0 && h('details', {}, h('summary', {}, '看短文翻譯'),
    reading.translation.map((p) => h('p', { class: 'note' }, p)));

  function readingScreen() {
    const { hw } = lesson;
    const count = hw.questions.filter((q) => q.block === '閱讀').length;
    show([lessonTop(),
      h('p', { class: 'task' }, '閱讀短文'),
      es(hw.reading.title, 'h1', 'prompt'),
      h('p', { class: 'hint' }, `先讀一遍，抓大意就好，不用每個字都懂。${count ? `接著有 ${count} 題，答題時可以回來看。` : ''}`),
      passage(hw.reading),
    ], dock(nextButton(count ? '讀完了，開始答題' : '讀完了')));
  }

  // 完整的句子：填空題把答案放進空格，閱讀題是問句加答案
  const solved = (q) => (/_{3,}/.test(q.prompt) ? q.prompt.replace(/_{3,}/, q.answers[0]) : `${q.prompt} ${q.answers[0]}`);

  // 把 ___ 換成底線或答案
  function promptNodes(prompt, fill) {
    const parts = prompt.split(/_{3,}/);
    return parts.flatMap((p, i) => (i ? [h('span', { class: 'gap', 'aria-label': fill ? undefined : '空格' }, fill || '\u00a0'), p] : [p]));
  }

  function questionScreen(step) {
    const q = lesson.hw.questions.find((x) => x.id === step.id);
    const writing = q.type === '造句';
    const reading = q.block === '閱讀' && lesson.hw.reading;
    const prompt = h('h1', { class: `prompt${writing ? ' zh' : ''}`, lang: writing ? undefined : 'es', tabindex: '-1' }, promptNodes(q.prompt));
    const verdict = h('div', { 'aria-live': 'polite' });
    let getAnswer;
    let control;
    let focusTarget;
    let lock;

    const check = h('button', { class: 'btn main', type: 'button', disabled: true, onclick: () => submit(getAnswer()) }, writing ? '存下這句' : '對答案');
    const skip = h('button', { class: 'btn', type: 'button', onclick: () => submit('') }, '不會');

    if (q.type === '選擇') {
      let picked = '';
      const options = shuffle(q.options);
      const buttons = options.map((o) => h('button', {
        type: 'button', lang: 'es', 'aria-pressed': 'false',
        onclick: (e) => {
          picked = o;
          buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          check.disabled = false;
        },
      }, o));
      getAnswer = () => picked;
      control = h('div', { class: 'options' }, buttons);
      lock = () => buttons.forEach((b, i) => {
        b.disabled = true;
        if (Grading.grade(q, options[i]) === RESULT.right) b.classList.add('is-right');
        else if (options[i] === picked) b.classList.add('is-wrong');
      });
      focusTarget = prompt;
    } else {
      const input = h(writing ? 'textarea' : 'input', {
        class: 'answer', lang: 'es', rows: writing ? 3 : undefined, type: writing ? undefined : 'text',
        'aria-label': '你的答案', autocomplete: 'off', autocapitalize: writing ? 'sentences' : 'none', autocorrect: 'off', spellcheck: 'false',
        oninput: () => { check.disabled = !input.value.trim(); },
        onkeydown: (e) => {
          if (e.key !== 'Enter' || e.isComposing || e.repeat || e.shiftKey) return;
          e.preventDefault();
          if (!check.disabled) check.click();
        },
      });
      const accents = accentKeys(`áéíóúüñ${writing ? '¿¡' : ''}`, () => input);
      getAnswer = () => input.value.trim();
      control = h('div', {}, input, accents);
      lock = () => { input.disabled = true; accents.remove(); };
      focusTarget = input;
    }

    function submit(answer) {
      const result = answer ? Grading.grade(q, answer) : RESULT.wrong;
      let text = Markdown.setField(lesson.text, '題目', q.id, '我的答案', answer || '（不會）');
      text = Markdown.setField(text, '題目', q.id, '結果', result);
      commit(lesson, Markdown.setMeta(text, '狀態', '進行中'));
      lock();
      if (!writing) prompt.replaceChildren(...promptNodes(q.prompt, q.answers[0]));
      const readAll = reading && lesson.hw.questions.every((x) => x.block !== '閱讀' || x.result);
      verdict.replaceChildren(verdictBox(q, answer, result), (readAll && translation(reading)) || '');
      const go = nextButton('下一步');
      document.querySelector('.dock > div').replaceChildren(go);
      go.focus({ preventScroll: true });
      verdict.scrollIntoView({ block: 'nearest' });
    }

    show([lessonTop(), h('p', { class: 'task' }, reading ? '根據短文，選出正確的答案' : TASKS[q.type] || '作答'),
      reading && h('details', { class: 'reread' }, h('summary', {}, '回去看短文'), passage(reading)),
      q.block === '閱讀' && !reading && h('p', { class: 'verdict accent' }, '這題要看短文作答，但這份作業裡讀不到短文。請先離開並重新整理網頁；還是沒有的話，按「不會」跳過。'),
      prompt,
      q.hint && h('p', { class: 'hint' }, `提示：${q.hint}`), control, verdict], dock(skip, check));
    focusTarget.focus({ preventScroll: true });
  }

  function verdictBox(q, answer, result) {
    const model = q.answers[0] || '';
    const full = q.type === '造句' ? model : solved(q);
    let kind = 'wrong';
    let title = answer ? '答錯了' : `答案是 ${model}`;
    if (result === RESULT.right) { kind = 'right'; title = '答對了'; }
    if (result === RESULT.accent) { kind = 'accent'; title = `答對了，注意重音：${model}`; }
    if (result === RESULT.pending) { kind = 'pending'; title = isTest(lesson.hw) ? '已存下，做完後由 AI 批改' : isLate() ? '已存下，下次出題時會批改' : '已存下，明天早上會批改'; }
    if (result === RESULT.wrong && answer && Grading.onlyAccentWrong(q, answer)) title = `只差重音：${model}`;
    if (q.type === '造句' && !answer) title = '可以這樣說';
    return h('div', { class: `verdict ${kind}` },
      verdictTitle(result, title),
      kind === 'pending' && model && h('p', { class: 'note' }, '參考說法'),
      full && h('p', { class: 'full' }, es(full), playButton(full)),
      q.note && h('p', { class: 'note' }, q.note));
  }

  // 題目都做完後更新單字卡與動詞卡
  function applyReview(target) {
    target.review = target.review || (async () => {
      try {
        if (target.hw.meta['複習已更新'] === '是') return;
        const cards = Review.summarize(target.hw);
        const current = await Promise.all(cards.map((c) => files.read(c.path)));
        const rows = [];
        for (let i = 0; i < cards.length; i++) {
          rows.push(Review.indexRow(cards[i].path, await writeCard(cards[i], current[i], target.date)));
        }
        if (rows.length) await writeIndex(rows);
        commit(target, Markdown.setMeta(target.text, '複習已更新', '是'));
      } catch (e) { target.review = null; throw e; }
    })();
    return target.review;
  }

  async function writeCard(card, before, date) {
    for (let attempt = 0; ; attempt++) {
      const after = Review.updateCard(before, card, date);
      if (after === before) return after;
      try { await files.write(card.path, after); return after; } catch (e) {
        if (e.kind !== 'conflict' || attempt >= 2) throw e;
        before = await files.read(card.path);
      }
    }
  }

  async function writeIndex(rows) {
    const path = '複習清單.md';
    for (let attempt = 0; ; attempt++) {
      const before = await files.read(path);
      // 第一次建立時，把已經存在的卡片也收進來
      const known = before ? [] : (await Promise.all(['單字', '動詞'].map((k) => files.readAll(k)))).flat()
        .filter((f) => Markdown.scan(f.text).meta['下次複習']).map((f) => Review.indexRow(f.path, f.text));
      try { await files.write(path, Review.updateIndex(before, [...known, ...rows])); return; } catch (e) {
        if (e.kind !== 'conflict' || attempt >= 2) throw e;
      }
    }
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const area = h('textarea', { value: text });
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    }
  }

  // ---- 跟讀（shadowing）：每句播三輪，跟著聲音一起念。不錄音、不評分、不存檔 ----
  const ROUNDS = [
    { name: '先聽一次', tip: '先不要念，注意哪裡重、哪裡連在一起。', rate: 0.9 },
    { name: '慢速跟讀', tip: '聲音一出來就跟著念，只慢半拍，不要等它講完。', rate: 0.7 },
    { name: '正常速度跟讀', tip: '不看文字再跟一次。念錯不要停，跟上後面就好。', rate: 1, hidden: true },
  ];

  // top：頁首；done：念完或跳過時執行；doneLabel：最後一句念完的按鈕
  function shadowing(lines, { top, done, doneLabel }) {
    function draw(n, round, peek) {
      const line = lines[n];
      const now = ROUNDS[round]; // 第一句開始前是 undefined
      const go = (nextLine, nextRound) => {
        draw(nextLine, nextRound);
        say(lines[nextLine].text, ROUNDS[nextRound].rate);
        document.querySelector('.dock .main').focus({ preventScroll: true });
      };
      const covered = now && now.hidden && !peek;
      let main = ['開始，先聽一次', () => go(n, 0)];
      if (now && ROUNDS[round + 1]) main = [ROUNDS[round + 1].name, () => go(n, round + 1)];
      else if (now && lines[n + 1]) main = ['下一句', () => go(n + 1, 0)];
      else if (now) main = [doneLabel, done];
      show([top(),
        h('p', { class: 'task' }, `跟讀 ${n + 1} / ${lines.length}${now ? `：${now.name}` : ''}`),
        covered ? h('button', { class: 'btn wide covered', type: 'button', onclick: () => draw(n, round, true) }, '看文字') : es(line.text, 'h1', 'prompt'),
        line.zh && h('p', { class: 'hint' }, line.zh),
        h('p', { class: 'tip' }, now ? now.tip : `跟著聲音一起念出來，練發音和語調。共 ${lines.length} 句，每句播三次，大約 2 分鐘。`),
        h('button', { class: 'text-btn', type: 'button', onclick: done }, '跳過跟讀'),
      ], dock(now && h('button', { class: 'btn', type: 'button', onclick: () => say(line.text, now.rate) }, '再播一次'),
        h('button', { class: 'btn main', type: 'button', onclick: main[1] }, main[0])));
    }
    draw(0, -1);
  }

  function shadowScreen({ lines }) {
    applyReview(lesson).catch((e) => console.error(e)); // 題目都做完了，先在背景更新
    const last = lesson.index === lesson.steps.length - 1;
    shadowing(lines, { top: lessonTop, done: next, doneLabel: last ? '完成這份作業' : '接著開口聊' });
  }

  function speakingScreen() {
    const target = lesson;
    applyReview(target).catch((e) => console.error(e)); // 趁聊天時先在背景更新
    const notes = h('textarea', { id: 'notes', class: 'paste', value: lesson.hw.speakingNotes });
    const copyButton = h('button', {
      class: 'btn wide', type: 'button',
      onclick: async () => toast(await copy(lesson.hw.speaking) ? '已複製。貼到你的 AI，再打開語音模式。' : '無法自動複製。請長按下方文字手動複製。'),
    }, '複製提示詞');
    const done = h('button', {
      class: 'btn main', type: 'button',
      onclick: () => guarded(done, async () => {
        done.textContent = '存檔中…';
        await applyReview(target);
        let text = target.text;
        if (notes.value.trim()) text = Markdown.setQuotedSection(text, '口說錯誤整理', notes.value);
        commit(target, Markdown.setMeta(text, '狀態', '完成'));
        await flush(target);
        if (lesson === target && done.isConnected) next();
      }),
    }, '完成這份作業');
    show([lessonTop(),
      h('h1', { class: 'prompt zh' }, '開口聊一聊'),
      h('p', { class: 'tip' }, '把提示詞貼到你的 AI，用語音模式聊大約 5 分鐘。'),
      h('div', { class: 'stack' }, copyButton),
      h('pre', { class: 'script', tabindex: '0', 'aria-label': '提示詞內容' }, lesson.hw.speaking),
      h('div', { class: 'block' },
        h('label', { for: 'notes' }, '貼回 AI 的錯誤整理（可以不填）'),
        h('p', { class: 'hint' }, '下一份作業會針對這些地方出題。'), notes),
    ], dock(done));
  }

  async function finish() {
    const target = lesson;
    if (target.hw.meta['狀態'] === '完成' && target.hw.meta['複習已更新'] === '是') { showResult(); return; }
    // 沒有口說的作業（例如程度測驗）在這裡收尾
    await load('', async () => {
      await applyReview(target);
      commit(target, Markdown.setMeta(target.text, '狀態', '完成'));
      await flush(target);
      return [];
    }, showResult);
  }

  // 做完才想到要貼口說的錯誤整理：在完成畫面和「今天」頁都能補
  function lateNotes() {
    const target = lesson;
    if (!target.hw.speaking || target.hw.speakingNotes) return null;
    const notes = h('textarea', { id: 'notes', class: 'paste' });
    const save = h('button', {
      class: 'btn wide', type: 'button',
      onclick: () => {
        if (!notes.value.trim()) { toast('先把 AI 的錯誤整理貼上來。'); notes.focus(); return; }
        guarded(save, async () => {
          save.textContent = '存檔中…';
          commit(target, Markdown.setQuotedSection(target.text, '口說錯誤整理', notes.value));
          await flush(target);
          card.replaceWith(h('p', { class: 'tip', role: 'status' }, '口說的錯誤整理存好了。'));
        });
      },
    }, '存下錯誤整理');
    const card = h('section', { class: 'block remind' },
      h('h2', {}, h('label', { for: 'notes' }, '口說的錯誤整理還沒貼')),
      h('p', {}, '聊完請 AI 整理你的錯誤，貼到這裡，下一份作業會針對這些地方出題。沒有聊也可以不貼。'),
      notes, h('div', { class: 'stack' }, save));
    return card;
  }

  function showResult() {
    const test = isTest(lesson.hw) && !isDemo();
    show([
      h('h1', { class: 'prompt zh' }, test ? '測驗完成了' : isLate() ? `${niceDate(lesson.date)}的作業完成了` : '今天的作業完成了'),
      h('p', { class: 'hint' }, scoreLine(lesson.hw)),
      test && aiPanel('test'),
      Tiles.bench({ count: lesson.steps.length, laid: lesson.steps.length, cls: 'finished', label: '貼滿碎磚花朵的波浪長椅' }),
      lateNotes(),
      !test && nextSteps(),
      missedList(lesson.hw),
    ], dock(h('button', { class: test ? 'btn' : 'btn main', type: 'button', onclick: showToday }, '回到今天')));
  }

  // ---- 告訴使用者現在在哪、接下來做什麼 ----
  const stepItem = (title, text, props) => h('li', props, h('strong', {}, title), h('span', {}, text));

  // Claude 要另外連接 Dropbox，和登入網站是兩件事，第一次使用的人常漏掉
  function connectGuide() {
    return h('details', { class: 'connect' }, h('summary', {}, '怎麼讓 Claude 連接 Dropbox？'),
      h('ol', {},
        stepItem('1. 打開連接器設定', '在 Claude 選「自訂（Customize）」，再選「連接器（Connectors）」。'),
        stepItem('2. 加入 Dropbox', '按新增，搜尋 Dropbox 並連接。'),
        stepItem('3. 登入並允許', '要用和這個網站相同的 Dropbox 帳號，不然 Claude 會找不到作業。'),
        stepItem('4. 試一下', '在 Claude 輸入「列出我 Dropbox 最上層的資料夾」。看得到資料夾就成功了。')),
      h('p', { class: 'hint' }, '選單位置可能隨版本不同，請看 ',
        h('a', { href: 'https://help.dropbox.com/integrations/connect-dropbox-to-claude', target: '_blank', rel: 'noopener' }, 'Dropbox 的官方說明'),
        '。Claude 的連接器可能看得到你整個 Dropbox，授權前請留意。'));
  }

  // 網站查不到 Claude 有沒有排程，所以由使用者回報，記在 letsespanol.json，每台裝置通用
  function scheduleCard(main) {
    if (isDemo() || box.schedule) return null;
    const answer = (label, value, message) => {
      const button = h('button', { class: 'text-btn', type: 'button', onclick: () => guarded(button, async () => {
        await box.setSchedule(value);
        toast(message);
        await showToday();
      }) }, label);
      return button;
    };
    return h('section', { class: 'block remind' }, h('h2', {}, '還差一步：設定每日排程'),
      h('p', {}, '設定一次，以後每天早上 6 點 AI 會自動批改和出題。沒有設定的話，明天不會有新作業，要自己請 AI 出題。'),
      h('div', { class: 'stack' }, h('button', { class: `btn wide${main ? ' main' : ''}`, type: 'button', onclick: showSetup }, '設定每日排程')),
      answer('已經設定好了', 'on', '記下了，之後不再提醒。'),
      answer('不用，我自己請 AI 出題', 'off', '好，之後不再提醒。想設定時，到「今天」頁最下面。'));
  }

  // 第一次使用的四個步驟
  function journey() {
    const steps = [
      ['做程度測驗', '15 題，大約 5 到 10 分鐘。不會的按「不會」，不要猜。'],
      ['請 AI 批改', '做完馬上複製提示詞給你的 AI，大約等 1 到 2 分鐘。AI 要先連接 Dropbox，建議現在就設定好。'],
      ['開始第一份作業', '當天就能做。之後每天一份，大約 15 分鐘。'],
      ['設定每日排程', '設定一次，以後每天早上自動出題。需要 Claude 付費方案，也可以不設定。'],
    ];
    return h('section', { class: 'block next' }, h('h2', {}, '第一次使用'), h('ol', { class: 'journey' },
      steps.map(([title, text], i) => stepItem(`${i + 1}. ${title}`, text, { 'aria-current': i === 0 ? 'step' : undefined }))), connectGuide());
  }

  // 每日作業做完之後
  function nextSteps() {
    if (isDemo()) {
      return h('section', { class: 'block next' }, h('h2', {}, '接下來'),
        h('p', {}, '試用版到這裡結束，不會批改造句。改用 Dropbox 登入後，會先做程度測驗，再由 AI 依你的程度出作業。'));
    }
    if (isLate()) {
      return [scheduleCard(true), h('section', { class: 'block next' }, h('h2', {}, '接下來'), h('ol', {},
        stepItem('現在', '這份作業完成了。作答已存進 Dropbox，可以關掉網頁。'),
        beforeSchedule() ? stepItem('今天早上 6 點', 'AI 會自動批改這份作業，再出今天的新作業。')
          : stepItem('今天的作業', '回到「今天」頁。新作業還沒出現的話，可以在那裡複製提示詞，請 AI 批改這一份並出題。')))];
    }
    return [scheduleCard(true), h('section', { class: 'block next' }, h('h2', {}, '接下來'), h('ol', {},
      stepItem('現在', '今天完成了。作答已存進 Dropbox，可以關掉網頁。'),
      box.schedule === 'on' ? [
        stepItem('明天早上 6 點', 'AI 會自動批改造句，再依今天的表現出新作業。'),
        stepItem('明天打開網站', '先看今天的批改，再開始新作業。'),
      ] : stepItem('明天打開網站', `${box.schedule ? '' : '還沒設定排程的話，'}在「今天」頁複製提示詞給 AI，它會批改今天的作業，再出新的一份。`))),
    oneMore()];
  }

  // 今天做完還想練：請 AI 先批改剛做完的，再出一份
  function oneMore() {
    const { path, date } = lesson;
    if (date !== today()) return null;
    if (partOf(dateOf(path)) >= Review.MAX_PER_DAY) {
      return h('p', { class: 'hint' }, `今天已經有 ${Review.MAX_PER_DAY} 份，到這裡就好。剩下的留給明天，記得比較牢。`);
    }
    if (isWaiting(path)) return aiPanel('extra');
    const invite = h('section', { class: 'block next' }, h('h2', {}, '還想再練嗎？'),
      h('p', {}, `可以請 AI 再出一份，一天最多 ${Review.MAX_PER_DAY} 份。新單字會變多，之後幾天的複習也會增加。`),
      h('div', { class: 'stack' }, h('button', { class: 'btn wide', type: 'button', onclick: () => invite.replaceWith(aiPanel('extra')) }, '再來一份')));
    return invite;
  }

  // ---- 請 AI 現在批改或出題，並等作業出現 ----
  const WAITING = 'letsespanol:waiting';
  let runPrompt = '';
  let extraPrompt = '';
  // 記下是在等哪一份之後的作業，才不會做完新的一份又顯示還在等
  function isWaiting(known) {
    const [since, path] = (localStorage.getItem(WAITING) || '').split('|');
    return path === (known || '') && Date.now() - Number(since) < 30 * 60000;
  }
  let panel = null; // { el, check }

  function aiPanel(kind) {
    const el = h('section', { class: 'block next' });
    const known = lesson && lesson.path;
    const prompt = kind === 'extra' ? extraPrompt : runPrompt;
    let busy = false;

    async function check(manual) {
      if (busy) return;
      busy = true;
      try {
        const path = await newestToday();
        if (!el.isConnected) return;
        if (path && path !== known) {
          localStorage.removeItem(WAITING);
          await showToday();
          toast(kind === 'extra' ? '新的一份作業好了。' : '今天的作業好了。');
        } else if (manual) toast('還沒收到作業。AI 回覆完成後再按一次。');
      } catch (e) {
        console.error(e);
        if (manual) toast('連不上 Dropbox。請確認網路，再按一次。');
      } finally { busy = false; }
    }

    async function copyPrompt() {
      if (await copy(prompt)) {
        localStorage.setItem(WAITING, `${Date.now()}|${known || ''}`);
        draw();
        toast('已複製。現在貼到你的 AI。');
      } else {
        el.querySelector('.prompt-text').open = true;
        toast('無法自動複製。請長按下方文字手動複製。');
      }
    }

    function draw() {
      const waiting = isWaiting(known);
      const button = (label, main, onclick) => h('button', { class: `btn wide${main ? ' main' : ''}`, type: 'button', onclick }, label);
      const [title, what] = {
        test: ['接下來：馬上請 AI 批改', '批改測驗，並出今天的第一份作業'],
        daily: ['現在就請 AI 出題', '出今天的作業'],
        extra: ['請 AI 再出一份', '批改剛做完的作業，再出一份新的'],
      }[kind];
      el.replaceChildren(...(waiting ? [
        h('h2', {}, '正在等 AI 的作業'),
        h('p', { role: 'status' }, '把提示詞貼給 AI 並送出後，大約等 1 到 2 分鐘。這一頁會自動檢查，作業好了就會打開。你也可以先離開，晚點再回來。'),
        h('div', { class: 'stack' }, button('現在檢查', true, () => check(true)), button('再複製一次提示詞', false, copyPrompt)),
        h('p', { class: 'hint' }, '等超過 5 分鐘的話，回去看 AI 是不是在等你按「允許」，或回報了錯誤。如果它說讀不到 Dropbox，請確認已經連接。'),
        connectGuide(),
      ] : [
        h('h2', {}, title),
        h('p', {}, `你的 AI 會${what}。需要能讀寫 Dropbox 的 AI，例如已連接 Dropbox 的 Claude。`),
        connectGuide(),
        h('div', { class: 'stack' }, button('複製給 AI 的提示詞', true, copyPrompt)),
        h('ol', {},
          stepItem('1. 複製提示詞', '按上面的按鈕。'),
          stepItem('2. 貼到 AI 並送出', '它詢問能不能使用 Dropbox 時，按「允許」。'),
          stepItem('3. 回到這一頁等', '大約 1 到 2 分鐘，作業好了會自動打開。')),
        kind === 'test' && h('p', { class: 'hint' }, '已經設定每日排程的話，也可以不做這一步，等下一個早上 6 點自動處理。'),
      ]).filter(Boolean),
      h('details', { class: 'prompt-text' }, h('summary', {}, '看提示詞內容'), h('pre', { class: 'script', tabindex: '0' }, prompt)));
    }

    draw();
    panel = { el, check };
    const timer = setInterval(() => {
      if (!el.isConnected) clearInterval(timer);
      else if (!document.hidden) check(false);
    }, 15000);
    return el;
  }

  function scoreLine(hw) {
    const graded = hw.questions.filter((q) => q.result && q.result !== RESULT.pending);
    const right = graded.filter((q) => q.result !== RESULT.wrong).length;
    const pending = hw.questions.filter((q) => q.result === RESULT.pending).length;
    return `${graded.length} 題答對 ${right} 題${pending ? `，${pending} 題造句等待批改` : ''}。`;
  }

  function missedList(hw) {
    const missed = hw.questions.filter((q) => q.type !== '造句' && [RESULT.wrong, RESULT.accent].includes(q.result));
    return missed.length > 0 && h('section', { class: 'block' }, h('h2', {}, '這幾題再看一眼'),
      h('ul', { class: 'rows' }, missed.map((q) => {
        const full = solved(q);
        return h('li', {}, h('div', { class: 'grow' }, es(full, 'div'), h('small', {}, `你寫的：${q.mine}`)), playButton(full));
      })));
  }

  // ---- 分頁：今天、單字、紀錄 ----
  const PETALS = '<path d="M4 12a4.6 4.6 0 1 1 8-8 4.6 4.6 0 1 1 8 8 4.6 4.6 0 1 1-8 8 4.6 4.6 0 1 1-8-8Z"/>';
  const TAB_ICONS = {
    今天: `${PETALS}<circle cx="12" cy="12" r="3"/>`,
    單字: '<path d="M8 4h11a1.5 1.5 0 0 1 1.5 1.5V16"/><rect x="3.5" y="7.5" width="13.5" height="12.5" rx="1.5"/><path d="M7 12h6.5M7 15.5h4"/>',
    紀錄: '<path d="M6 3.5h12a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  };
  function tabs(current) {
    const list = [['今天', showToday], ['單字', showCards], ['紀錄', showHistory]];
    return h('nav', { class: 'dock tabs', 'aria-label': '主選單' }, h('div', {}, list.map(([name, go]) =>
      h('button', { type: 'button', 'aria-current': name === current ? 'page' : undefined, onclick: go },
        svg('0 0 24 24', `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${TAB_ICONS[name]}</g>`), name))));
  }

  // 批改檔只用到標題、清單、段落
  function renderNotes(text) {
    const doc = Markdown.scan(text);
    const out = [];
    let list = null;
    doc.lines.slice(doc.metaEnd + 1).forEach((line) => {
      const item = line.match(/^[-*] (.+)/);
      if (item) {
        if (!list) out.push(list = h('ul', {}));
        list.append(h('li', {}, item[1]));
        return;
      }
      list = null;
      const head = line.match(/^#+ (.+)/);
      if (head) out.push(h('h3', {}, head[1]));
      else if (line.trim()) out.push(h('p', {}, line.trim()));
    });
    return h('div', { class: 'feedback' }, out);
  }

  // 這份作業之前最新的一份批改
  async function latestFeedback(feedbacks, before) {
    const name = feedbacks.map(dateOf).filter((n) => n < before).sort().pop();
    if (!name) return null;
    const [text, source] = await Promise.all([files.read(`批改/${name}.md`), files.read(homeworkPath(name))]);
    return { date: name, text, level: Markdown.scan(text).meta['程度'], test: !!source && isTest(Markdown.parseHomework(source)) };
  }

  // 規則由網站放進 Dropbox。只更新沒被改過的舊版本；你自己改過的不動。
  const OLD_RULES = [
    'eb632c1ddba9f25462446286f9bdeafbc84568b0d5633f929e8045d7810ea9b9',
    'dc4d2bf5bb596387e1d503edd4f3c500623e1146f9be8f773954ab5e97c9e934',
    '89b78c310100449352a9f2917378185defab0ef0f137312ef383dc86863ff297',
    '0de14f33d2a89c82a55bcf437c8d7af456c858c7fa0ed961c133a2fda7f38b68',
    '2aae5a376b2ed6e79968eb6504876da40ec26e8bd9a9aa72acabe3b578cb79d3',
    '8eb34a83ca7cfdd5c24add6147c6df1554f85577addf5585ca0bdf8e07aad2e0',
  ];
  let rulesReady = null;
  async function sha256(text) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function prepareRules() {
    if (rulesReady === files.id) return;
    const [rules, settings, prompt, extra, saved, savedSettings] = await Promise.all([
      asset('rules.md'), asset('settings.md'), asset('run-now-prompt.txt'), asset('extra-prompt.txt'),
      files.read('出題規則.md'), files.read('設定.md')]);
    runPrompt = prompt;
    extraPrompt = extra;
    try {
      const old = saved && saved.replace(/\r\n/g, '\n');
      if (!old || (old !== rules && OLD_RULES.includes(await sha256(old)))) await files.write('出題規則.md', rules);
      if (!savedSettings) await files.write('設定.md', settings);
    } catch (e) { if (e.kind !== 'conflict') throw e; } // 另一台裝置剛好也在放
    rulesReady = files.id;
  }

  async function showToday() {
    const leaving = lesson;
    await load(tabs('今天'), async () => {
      // 先等上一份作業寫完，才不會讀到舊的內容
      if (leaving) {
        await Promise.resolve(leaving.review).catch(() => {});
        await flush(leaving).catch(() => {});
      }
      await recoverDrafts();
      if (isDemo()) await seed();
      // 每次問 Dropbox 都要等，互不相干的就一起問
      const [homeworks, feedbacks] = await Promise.all([files.list('作業'), files.list('批改'), isDemo() || prepareRules()]);
      const date = today();
      const path = Review.newestHomework(homeworks, date);
      let test = null;
      let opened;
      let feedback;
      if (path) {
        [opened, feedback] = await Promise.all([openLesson(path), latestFeedback(feedbacks, dateOf(path))]);
      } else {
        let unfinished;
        [test, unfinished] = await Promise.all([findTest(), openUnfinished(homeworks, feedbacks)]);
        opened = test.path ? await openLesson(test.path) : test.graded ? unfinished : null;
        feedback = await latestFeedback(feedbacks, opened ? dateOf(opened.path) : '9999');
      }
      lesson = opened;
      return todayParts(date, feedback, test && !test.graded);
    }, () => { onToday = true; todayLoadedAt = Date.now(); updateSite().catch((e) => console.warn(e)); });
  }

  // 瀏覽器會快取舊程式，但出題規則總是最新的，兩邊不同步時舊程式會看不懂新作業。
  // 有新版就更新快取並重新載入。只在「今天」頁做，不打斷作答。
  const siteFiles = [location.pathname, ...[...document.querySelectorAll('script[src], link[rel="stylesheet"]')]
    .map((el) => el.getAttribute('src') || el.getAttribute('href')).filter((url) => !/^https?:/.test(url))];
  const readSite = (cache) => Promise.all(siteFiles.map(async (url) => {
    const res = await fetch(url, { cache });
    if (!res.ok) throw new Error(`讀不到 ${url}`);
    return res.text();
  }));
  const online = location.protocol.startsWith('http');
  const loadedSite = online ? readSite('force-cache').catch(() => null) : null; // 現在執行的版本
  const RELOADED = 'letsespanol:reloaded';
  async function updateSite() {
    const before = await loadedSite;
    if (!before || Date.now() - Number(sessionStorage.getItem(RELOADED)) < 60000) return; // 避免一直重新載入
    const latest = await readSite('no-cache');
    if (!onToday || latest.every((text, i) => text === before[i])) return;
    sessionStorage.setItem(RELOADED, Date.now());
    location.reload();
  }

  // 手機切回這一頁時更新，才會看到新作業和另一台裝置的進度
  let todayLoadedAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (panel && panel.el.isConnected) panel.check(false); // 從 AI 切回來時馬上檢查
    else if (onToday && Date.now() - todayLoadedAt > 60000) {
      const notes = document.getElementById('notes');
      if (!notes || !notes.value.trim()) showToday(); // 貼到一半不要重新整理
    }
  });

  function feedbackCard(feedback, open) {
    const title = feedback.test ? `測驗結果：你的程度是 ${feedback.level || '（見下方）'}` : `${niceName(feedback.date)}的批改`;
    return h('details', { class: 'feedback-card', open }, h('summary', {}, title), renderNotes(feedback.text));
  }

  // 今天的內容，照作答順序一個單元一列。順序由 steps 決定，才會和實際作答一致
  function unitList({ hw, steps, index }) {
    const count = (block) => hw.questions.filter((q) => q.block === block).length;
    const groups = { 複習: 'drill', 新單字: 'learn', 動詞: 'learn', 練習: 'drill', 閱讀: 'read', 跟讀: 'speak', 口說: 'speak' };
    const byKind = { word: '新單字', verb: '動詞', reading: '閱讀', shadow: '跟讀', speaking: '口說' };
    const nameOf = (s) => {
      if (s.kind !== 'question') return byKind[s.kind];
      const { block } = hw.questions.find((q) => q.id === s.id);
      return ['複習', '閱讀'].includes(block) ? block : '練習';
    };
    const names = steps.map(nameOf);
    const amounts = {
      複習: () => `${count('複習')} 題`, 新單字: () => `${hw.words.length} 個`, 動詞: () => `${hw.verbs.length} 個`,
      練習: () => `${names.filter((n) => n === '練習').length} 題`,
      閱讀: () => [hw.reading && '短文', count('閱讀') && `${count('閱讀')} 題`].filter(Boolean).join('和 '),
      跟讀: () => `${Markdown.shadowLines(hw).length} 句`, 口說: () => '聊一段',
    };
    return h('ol', { class: 'units', 'aria-label': '今天的內容' }, [...new Set(names)].map((name) => {
      const done = names.lastIndexOf(name) < index;
      const now = index > 0 && names[index] === name;
      const mark = svg('0 0 24 24', `${PETALS}${done ? '<path class="check" d="m8 12.2 2.8 2.8 5.2-5.8"/>' : '<circle cx="12" cy="12" r="3"/>'}`);
      return h('li', { class: `${groups[name]}${done ? ' done' : ''}`, 'aria-current': now ? 'step' : undefined },
        mark, h('strong', {}, name), now && h('small', {}, '做到這裡'), h('span', { class: 'amount' }, done ? '做完了' : amounts[name]()));
    }));
  }

  function todayParts(date, feedback, needsTest) {
    const test = lesson && isTest(lesson.hw);
    const parts = [street(), h('div', { class: 'topline' }, h('span', {}, niceDate(date)),
      lesson && h('span', {}, test ? '還沒有程度' : `程度 ${lesson.hw.meta['程度'] || ''}`))];
    if (lesson) {
      const { hw, steps, index } = lesson;
      const finished = index >= steps.length;
      const late = !test && isLate();
      const intro = Markdown.scan(lesson.text);
      const lead = intro.lines.slice(intro.metaEnd + 1, intro.sections[0] ? intro.sections[0].start : undefined)
        .filter((l) => l.trim() && !l.startsWith('# ')).join(' ');
      const label = finished ? (test ? '看測驗結果' : '看今天的結果') : `${index > 0 ? '繼續' : '開始'}${test ? '程度測驗' : '作業'}`;
      const waitingForAi = test && finished;
      parts.push(
        late && h('p', { class: 'tip' }, `這是${niceDate(lesson.date)}還沒做完的作業。${beforeSchedule()
          ? '早上 6 點會批改它，並換成今天的新作業，請在那之前做完。' : '可以先做完，今天的作業出現後就會換成新的。'}`),
        h('header', { class: 'title' }, es(hw.title, 'h1'), h('p', {}, hw.meta['主題'])),
        h('p', { class: 'lead' }, !test ? lead : finished ? '測驗做完了，接著請 AI 批改。' : '開始之前，先用 15 題找出你的程度。'),
        !test && !finished && unitList(lesson),
        feedback && !finished && feedbackCard(feedback, index === 0),
        test && !finished && journey(),
        waitingForAi && aiPanel('test'),
        (finished || index > 0) && h('p', { class: 'hint' }, finished ? scoreLine(hw)
          : `${test ? `做到第 ${index + 1} 步，共 ${steps.length} 步。` : ''}之前的作答都存好了。`),
        h('div', { class: finished ? 'stack' : 'stack start' }, h('button', { class: `btn wide${waitingForAi ? '' : ' main'}`, type: 'button', onclick: showStep }, label)),
        index > 0 && (finished || test) && Tiles.bench({ count: steps.length, laid: Math.min(index, steps.length) }),
        !finished && !test && scheduleCard(false),
        late && h('details', { open: isWaiting(lesson.path) }, h('summary', {}, '不做完，直接請 AI 出今天的作業'),
          h('p', { class: 'hint' }, 'AI 會批改已經寫的部分，沒寫的就跳過。'), aiPanel('daily')),
        finished && lateNotes(),
        finished && !test && nextSteps());
      if (feedback && finished) parts.push(feedbackCard(feedback, false));
    } else if (needsTest) {
      const begin = h('button', { class: 'btn main wide', type: 'button', onclick: () => guarded(begin, startTest) }, '開始程度測驗');
      parts.push(h('header', { class: 'title' }, h('h1', { class: 'prompt zh' }, '先找出你的程度')),
        h('p', { class: 'lead' }, '第一份不是一般的作業，而是程度測驗。AI 會依結果出適合你的題目。'),
        journey(), h('div', { class: 'stack start' }, begin));
    } else {
      const early = new Date().getHours() < 6;
      parts.push(h('div', { class: 'empty' }, h('h1', { class: 'prompt zh' }, '今天的作業還沒出現'),
        h('p', { class: 'hint' }, box.schedule !== 'on' ? '還沒有每日排程，所以不會自動出題。可以現在請 AI 出一份。'
          : early ? '早上 6 點會自動出現，等到那時候再來就好。'
            : '應該早上 6 點就會出現，可能是排程沒有執行。請到 Claude 看排程的執行紀錄，或現在請 AI 出一份。')),
      aiPanel('daily'), scheduleCard(false));
      if (feedback) parts.push(feedbackCard(feedback, false));
    }
    parts.push(isDemo()
      ? h('div', { class: 'footer' }, h('p', {}, '試用版：內容是範例，作答只存在這台裝置的瀏覽器。'),
        h('button', { class: 'text-btn', type: 'button', onclick: showVoices }, '朗讀聲音'),
        h('button', { class: 'text-btn', type: 'button', onclick: resetDemo }, '清除試用紀錄，重新開始'),
        h('button', { class: 'text-btn', type: 'button', onclick: leaveDemo }, '改用 Dropbox'))
      : h('div', { class: 'footer' }, h('p', {}, `作業存在 Dropbox 的 ${folderName(box.folder)}`),
        h('button', { class: 'text-btn', type: 'button', onclick: showSetup }, '設定每日出題'),
        h('button', { class: 'text-btn', type: 'button', onclick: showVoices }, '朗讀聲音'),
        h('button', { class: 'text-btn', type: 'button', onclick: showFolders }, '更換資料夾'),
        h('button', { class: 'text-btn', type: 'button', onclick: logout }, '登出')));
    return parts;
  }

  // 放一份測驗到今天，直接開始第一題
  async function startTest() {
    const path = homeworkPath(today());
    const text = (await asset('placement-test.md')).replace('{{今天}}', today());
    try { await files.write(path, text); } catch (e) { if (e.kind !== 'conflict') throw e; }
    lesson = await openLesson(path);
    showStep();
  }

  // ---- 朗讀聲音：點一個就試聽並改用它 ----
  const SAMPLE = 'Hola, ¿qué tal? ¿Nos tomamos algo en la terraza?';
  function showVoices() {
    const list = h('div');
    const region = (lang) => {
      const code = lang.replace('_', '-').split('-')[1];
      try { return new Intl.DisplayNames('zh-TW', { type: 'region' }).of(code) || lang; } catch (e) { return lang; }
    };
    function draw() {
      const voices = Voices.list();
      const chosen = voices.some((v) => Voices.idOf(v) === Voices.choice());
      const row = (title, note, active, id) => h('li', {}, h('button', {
        class: 'row', type: 'button', 'aria-pressed': String(active),
        onclick: () => { Voices.choose(id); draw(); say(SAMPLE); },
      }, h('span', { class: 'grow' }, h('strong', {}, title), h('br'), h('small', {}, note)),
      h('small', { class: `side${active ? ' right-text' : ''}` }, active ? '使用中' : '試聽並使用')));
      list.replaceChildren(voices.length ? h('ul', { class: 'rows block' },
        row('自動挑選', `目前是 ${Voices.current(true).name}`, !chosen, null),
        voices.map((v) => row(v.name, `${region(v.lang)}${Voices.isRobotic(v) ? '，機械聲' : ''}`, Voices.idOf(v) === Voices.choice(), Voices.idOf(v))))
        : h('p', { class: 'empty block' }, '這台裝置沒有西班牙語音，或還在載入。到系統的語音設定下載「西班牙文（西班牙）」後，再打開這一頁。'));
    }
    show([h('button', { class: 'text-btn', type: 'button', onclick: showToday }, '回到今天'),
      h('h1', { class: 'prompt zh' }, '朗讀聲音'),
      h('p', { class: 'hint' }, '點一個聲音就會試聽並改用它，只影響這台裝置。這裡和手機系統設定的聲音是分開的。'),
      list,
      h('p', { class: 'hint' }, '都不滿意的話，可以到系統的語音設定下載音質較好的西班牙語音。下載後重新打開網站，有出現在清單裡才能使用；有些手機不會把下載的聲音開放給網站。'),
    ], tabs(''));
    draw();
    Voices.onChange(() => { if (list.isConnected) draw(); });
  }

  // ---- 設定每日出題 ----
  async function asset(name) {
    const res = await fetch(`ai/${name}`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`讀不到 ai/${name}`);
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei';
    return (await res.text()).replace(/\r\n/g, '\n')
      .replaceAll('{{時區}}', zone).replaceAll('{{APP}}', window.DROPBOX_APP_NAME);
  }

  function showSetup() {
    return load(tabs(''), async () => {
      const [rules, settings, prompt, saved] = await Promise.all([
        asset('rules.md'), asset('settings.md'), asset('schedule-prompt.txt'), files.read('出題規則.md')]);
      const state = !saved ? 'missing' : saved.replace(/\r\n/g, '\n') === rules ? 'same' : 'different';
      const put = h('button', {
        class: `btn wide ${state === 'missing' ? 'main' : ''}`, type: 'button',
        onclick: () => {
          if (state === 'different' && !window.confirm('Dropbox 裡的出題規則和網站的版本不同。換成網站版本會蓋掉你自己改過的內容。要更換嗎？')) return;
          guarded(put, async () => {
            await files.write('出題規則.md', rules);
            if (!await files.read('設定.md')) await files.write('設定.md', settings);
            toast('出題規則和設定已放進 Dropbox。');
            await showSetup();
          });
        },
      }, state === 'missing' ? '放進 Dropbox' : '換成網站的版本');
      const copyPrompt = h('button', {
        class: `btn wide ${state === 'missing' ? '' : 'main'}`, type: 'button',
        onclick: async () => toast(await copy(prompt) ? '已複製。貼到 Claude 就會建立排程。' : '無法自動複製。請長按下方文字手動複製。'),
      }, '複製排程提示詞');
      const isOn = box.schedule === 'on';
      const report = h('button', {
        class: 'btn wide', type: 'button', disabled: isDemo(),
        onclick: () => guarded(report, async () => {
          await box.setSchedule(isOn ? 'off' : 'on');
          toast(isOn ? '記下了，改成自己請 AI 出題。' : '記下了，之後不再提醒。');
          await showToday();
        }),
      }, isOn ? '我停用排程了' : '我設定好排程了');
      return [
        h('button', { class: 'text-btn', type: 'button', onclick: showToday }, '回到今天'),
        h('h1', { class: 'prompt zh' }, '設定每日出題'),
        h('section', { class: 'block' }, h('h2', {}, '1. 把出題規則放進 Dropbox'),
          h('p', {}, state === 'missing' ? '會建立「出題規則.md」和「設定.md」。AI 每天照著規則出題，你可以在設定裡指定主題和份量。'
            : state === 'same' ? '已經放好，是最新的版本。想改主題或份量，請編輯 Dropbox 裡的「設定.md」。'
              : 'Dropbox 裡的規則和網站的版本不同，可能是你改過，或網站有新版。沒有問題就不用更換。'),
          state !== 'same' && h('div', { class: 'stack' }, put)),
        h('section', { class: 'block' }, h('h2', {}, '2. 建立每天早上 6 點的排程'),
          h('p', {}, '複製提示詞，貼到已經連接 Dropbox 的 Claude。自動排程需要 Claude 付費方案。'),
          connectGuide(),
          h('div', { class: 'stack' }, copyPrompt),
          h('pre', { class: 'script', tabindex: '0', 'aria-label': '排程提示詞' }, prompt)),
        h('section', { class: 'block' }, h('h2', {}, '3. 回報設定好了'),
          h('p', {}, box.schedule === 'on' ? '已經記下你設定好排程。如果之後停掉排程，按下面的按鈕，網站就不會再說明天會自動出題。'
            : 'Claude 說排程建立好之後，回來按這個按鈕，網站就不會再提醒。'),
          h('div', { class: 'stack' }, report)),
        h('section', { class: 'block' }, h('h2', {}, '4. 確認有作用'),
          h('p', {}, '排程會在下一個早上 6 點第一次執行。之後打開網站，看到新作業就代表成功。'),
          h('p', { class: 'hint' }, '不想等的話，',
            h('button', { class: 'text-btn', type: 'button', onclick: showToday }, '回到「今天」頁'),
            '。還沒有作業時，按「複製給 AI 的提示詞」，貼給 AI 就會馬上出題。')),
      ];
    });
  }

  // ---- 登入與資料夾 ----
  const folderName = (path) => `應用程式/${window.DROPBOX_APP_NAME}${path}`;
  const homeUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');

  function showWelcome(message) {
    const canLogin = location.protocol !== 'file:';
    const login = h('button', {
      class: 'btn main wide', type: 'button', disabled: !canLogin,
      onclick: () => guarded(login, async () => { location.href = await box.login(homeUrl()); }),
    }, '用 Dropbox 登入');
    show([
      street('tall'),
      h('header', { class: 'title' }, es('LetsEspañol', 'h1'), h('p', {}, '每天 15 分鐘，跟西班牙人聊起來')),
      message && h('p', { class: 'verdict accent', role: 'alert' }, message),
      h('p', { class: 'lead' }, '作業和學習紀錄都存在你的 Dropbox。這個網站只能讀寫自己的專用資料夾，看不到你的其他檔案。'),
      h('section', { class: 'block next' }, h('h2', {}, '開始前，先準備好'), h('ol', {},
        stepItem('Dropbox 帳號', '用來登入這個網站，也用來存作業。'),
        stepItem('已連接 Dropbox 的 Claude', '出題和批改都靠它。登入這個網站不會幫 Claude 連上 Dropbox，要在 Claude 裡另外連接一次。其他能讀寫 Dropbox 的 AI 也可以。'),
        stepItem('Claude 付費方案（選用）', '想每天早上自動出題才需要。沒有的話，想練的時候再請 AI 出題。')),
      connectGuide()),
      h('section', { class: 'block next' }, h('h2', {}, '第一次使用'), h('ol', {},
        stepItem('1. 用 Dropbox 登入', '選一個資料夾放作業。'),
        stepItem('2. 做程度測驗', '第一份是 15 題的測驗，不是一般作業。'),
        stepItem('3. 請 AI 批改', '它會依你的程度，當天就出第一份作業。'),
        stepItem('4. 設定每日排程', '設定一次，以後每天早上自動出題。'))),
      h('div', { class: 'stack' }, login,
        h('button', { class: 'btn wide', type: 'button', onclick: startDemo }, '先用範例試用')),
      !canLogin && h('p', { class: 'hint' }, '直接打開檔案時不能登入。請執行專案裡的 start.cmd，再從 http://localhost:8765/ 登入。'),
    ]);
  }

  // 點選或建立都是一步完成：選好就直接進到今天的作業
  function showFolders() {
    const changing = files === box;
    return load('', async () => {
      const list = (await box.subfolders('')).filter((f) => !Dropbox.FOLDERS.includes(f.name));
      const screen = h('div', { class: 'folders' });
      const use = (button, path, create) => guarded(button, async () => {
        button.textContent = '準備中…';
        screen.inert = true;
        try {
          if (create) await box.makeFolder(path);
          await box.chooseFolder(path);
        } finally { screen.inert = false; }
        lesson = null;
        files = box;
        toast(`作業會存在 ${folderName(path)}`);
        await showToday();
      });
      const pick = (label, path) => {
        if (changing && path === box.folder) return h('small', {}, '使用中');
        const button = h('button', { class: 'btn small', type: 'button', 'aria-label': `使用 ${label}`, onclick: () => use(button, path) }, '使用');
        return button;
      };
      const row = (label, path) => h('li', {}, h('span', { class: 'grow' }, label), pick(label, path));

      const name = h('input', { id: 'new-folder', class: 'answer', type: 'text', autocomplete: 'off', value: list.length ? '' : '每日作業' });
      const add = h('button', { class: 'btn main', type: 'submit' }, '建立並使用');
      const form = h('form', {
        class: 'inline-form',
        onsubmit: (e) => {
          e.preventDefault();
          const value = name.value.trim();
          if (!value || /[\\/:*?"<>|]/.test(value)) { toast('請輸入資料夾名稱，不能包含 \\ / : * ? " < > |'); return; }
          const same = list.find((f) => f.name.toLowerCase() === value.toLowerCase());
          use(add, same ? same.path : `/${value}`, !same);
        },
      }, name, add);

      screen.append(
        h('h1', { class: 'prompt zh' }, changing ? '換到哪個資料夾？' : '作業要存在哪個資料夾？'),
        h('p', { class: 'hint' }, `資料夾會放在你 Dropbox 的 ${folderName('')} 裡。`),
        changing ? h('p', { class: 'hint' }, `目前使用：${folderName(box.folder)}。更換後，原本的作業會留在舊資料夾，不會搬過去。`) : '',
        h('div', { class: 'block' }, h('label', { for: 'new-folder' }, '建立新資料夾'), form),
        h('section', { class: 'block' }, h('h2', {}, list.length ? '或使用現有的資料夾' : '或不另外建立資料夾'),
          h('ul', { class: 'rows' }, list.map((f) => row(f.name, f.path)), row(`直接存在 ${window.DROPBOX_APP_NAME} 裡`, ''))),
        changing ? h('button', { class: 'text-btn', type: 'button', onclick: showToday }, '取消，不更換') : '');
      return screen;
    });
  }

  async function startDemo() {
    localStorage.setItem(DEMO, '1');
    files = window.LocalFiles;
    lesson = null;
    await showToday();
  }

  async function leaveDemo() {
    localStorage.removeItem(DEMO);
    lesson = null;
    files = null;
    await openDropbox();
  }

  async function logout() {
    const unsaved = Object.keys(localStorage).some((k) => k.startsWith(draftPrefix()));
    if (!window.confirm(unsaved ? '有作答還沒存到 Dropbox。登出後會先留在這台裝置，下次登入再補存。要登出嗎？' : '要登出 Dropbox 嗎？作業會留在你的 Dropbox。')) return;
    await box.logout();
    lesson = null;
    files = null;
    showWelcome();
  }

  function openDropbox() {
    if (!box.signedIn()) { showWelcome(); return undefined; }
    let ready = false;
    return load('', async () => { ready = await box.loadFolder(); return []; }, () => {
      if (!ready) return showFolders();
      files = box;
      return showToday();
    });
  }

  async function resetDemo() {
    if (!window.confirm('會清除這台裝置上的試用作答和單字紀錄。要重新開始嗎？')) return;
    files.clear();
    lesson = null;
    await showToday();
  }

  function showCards() {
    return load(tabs('單字'), async () => {
      const date = today();
      const cardsIn = async (kind) => (await files.readAll(kind)).map(({ path, text }) => ({ name: dateOf(path), meta: Markdown.scan(text).meta }));
      const [words, verbs] = await Promise.all([cardsIn('單字'), cardsIn('動詞')]);
      return [h('h1', { class: 'prompt zh' }, '學過的單字和動詞'),
        [['單字', words], ['動詞', verbs]].map(([name, cards]) => h('section', { class: 'block' }, h('h2', {}, `${name}（${cards.length}）`),
          name === '動詞' && cards.length > 0 && h('p', { class: 'hint' }, '點一個動詞，看變化表並練習。'),
          cards.length ? h('ul', { class: 'rows' }, cards.map((c) => {
            const row = [h('div', { class: 'grow' }, es(c.name, 'div'), h('small', {}, c.meta['意思'] || '')),
              h('small', { class: 'side' }, Review.isDue(c.meta, date) ? '該複習了' : `${c.meta['下次複習'].slice(5).replace('-', '/')} 複習`)];
            return h('li', {}, name === '動詞'
              ? h('button', { class: 'row', type: 'button', onclick: () => showVerb(c.name, c.meta['意思']) }, row, nextArrow()) : row,
            playButton(c.name));
          })) : h('p', { class: 'empty' }, '做完第一份作業後，這裡會出現學過的字。')))];
    });
  }

  // 動詞的變化表來自歷次作業：教它的時候，和複習到它的時候
  function showVerb(name, meaning) {
    return load(tabs('單字'), async () => {
      const homeworks = (await files.readAll('作業')).map((f) => Markdown.parseHomework(f.text));
      const verb = Review.verbLessons(homeworks, name);
      return [h('button', { class: 'text-btn', type: 'button', onclick: showCards }, '回到單字'),
        h('div', { class: 'word-head' }, es(name, 'h1'), playButton(name)),
        h('p', { class: 'meaning' }, meaning || verb.meaning),
        verb.focus && h('p', { class: 'hint' }, verb.focus),
        verb.tenses.map((t, i) => h('section', { class: 'block' }, h('h2', {}, t.name),
          h('details', { open: i === 0 }, h('summary', {}, '變化表'), formsTable(t.forms)),
          h('div', { class: 'stack' }, h('button', {
            class: 'btn wide', type: 'button', onclick: () => practiceForms(name, t, () => showVerb(name, meaning)),
          }, `練習${t.name}`)))),
        verb.tenses.length ? h('p', { class: 'hint' }, '這裡可以隨時練，不會改變下次複習的日期。作業複習到這個動詞時，會依你的程度補上其他時態。')
          : h('p', { class: 'empty block' }, '還沒有這個動詞的變化表。等作業教到或複習到它，就會出現在這裡。'),
        exampleLine(verb.example, verb.exampleZh)];
    });
  }

  // 蓋住變化表，自己填。only 是要練的人稱，沒有給就全部練
  function practiceForms(name, tense, back, only) {
    const blank = (form) => !/\p{L}/u.test(form); // 命令式沒有 yo，會寫成「—」
    const people = (only || PRONOUNS.map((_, i) => i)).filter((i) => !blank(tense.forms[i]));
    let current;
    const inputs = people.map((i, n) => h('input', {
      type: 'text', lang: 'es', 'aria-label': PRONOUNS[i], autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
      enterkeyhint: n < people.length - 1 ? 'next' : 'done',
      onfocus: (e) => { current = e.currentTarget; },
      oninput: () => { check.disabled = !inputs.some((x) => x.value.trim()); },
      onkeydown: (e) => {
        if (e.key !== 'Enter' || e.isComposing || e.repeat) return;
        e.preventDefault();
        if (inputs[n + 1]) inputs[n + 1].focus();
        else if (!check.disabled) check.click();
      },
    }));
    const cells = inputs.map((input) => h('td', { lang: 'es' }, input));
    const accents = accentKeys('áéíóúüñ', () => inputs.find((x) => x === document.activeElement) || current || inputs[0]);
    const verdict = h('div', { 'aria-live': 'polite' });
    const check = h('button', { class: 'btn main', type: 'button', disabled: true, onclick: grade }, '對答案');
    const skip = h('button', { class: 'btn', type: 'button', onclick: grade }, '看答案');

    function grade() {
      const missed = [];
      people.forEach((i, n) => {
        const q = { type: '動詞變化', answers: tense.forms[i].split('|').map((a) => a.trim()) };
        const mine = inputs[n].value.trim();
        const right = Grading.grade(q, mine) === RESULT.right;
        if (!right) missed.push(i);
        const note = right ? '答對' : !mine ? '沒有填' : `${Grading.onlyAccentWrong(q, mine) ? '只差重音，' : ''}你寫的：${mine}`;
        cells[n].className = right ? 'is-right' : 'is-wrong';
        cells[n].replaceChildren(q.answers.join(' / '), h('small', {}, note));
      });
      accents.remove();
      verdict.replaceChildren(h('div', { class: `verdict ${missed.length ? 'wrong' : 'right'}` },
        verdictTitle(missed.length ? RESULT.wrong : RESULT.right, missed.length ? `${people.length} 個答對 ${people.length - missed.length} 個` : '全部答對了')));
      const again = h('button', { class: 'btn main', type: 'button', onclick: () => practiceForms(name, tense, back, missed.length ? missed : undefined) },
        missed.length ? `再練錯的 ${missed.length} 個` : '全部再練一次');
      document.querySelector('.dock > div').replaceChildren(h('button', { class: 'btn', type: 'button', onclick: back }, '結束練習'), again);
      again.focus({ preventScroll: true });
      verdict.scrollIntoView({ block: 'nearest' });
    }

    show([h('button', { class: 'text-btn', type: 'button', onclick: back }, '離開'),
      h('p', { class: 'task' }, `填入${tense.name}的變化，重音也要寫對`),
      h('div', { class: 'word-head' }, es(name, 'h1')),
      h('table', { class: 'forms' }, h('tbody', {}, people.map((i, n) =>
        h('tr', {}, h('th', { scope: 'row', lang: 'es' }, PRONOUNS[i]), cells[n])))),
      accents, verdict], dock(skip, check));
    inputs[0].focus({ preventScroll: true });
  }

  function showHistory() {
    return load(tabs('紀錄'), async () => {
      const items = (await files.readAll('作業')).map(({ path, text }) => ({ date: dateOf(path), hw: Markdown.parseHomework(text) }))
        .sort((a, b) => (a.date < b.date ? 1 : -1));
      return [h('h1', { class: 'prompt zh' }, '做過的作業'),
        items.length > 0 && h('p', { class: 'hint' }, '點一份作業，看作答和批改。'),
        items.length ? h('ul', { class: 'rows block' }, items.map(({ date, hw }) => h('li', {},
          h('button', { class: 'row', type: 'button', onclick: () => showRecord(date) },
            h('span', { class: 'grow' }, es(hw.title, 'div'), h('small', {}, niceName(date))),
            h('small', { class: 'side' }, hw.meta['狀態'] || '未開始'), nextArrow()))))
          : h('p', { class: 'empty block' }, '還沒有作業。')];
    });
  }

  function showRecord(date) {
    return load(tabs('紀錄'), async () => {
      const [text, feedback] = await Promise.all([files.read(homeworkPath(date)), files.read(`批改/${date}.md`)]);
      const hw = Markdown.parseHomework(text || '');
      const answered = hw.questions.filter((q) => q.result);
      const lines = Markdown.shadowLines(hw);
      const back = () => showRecord(date);
      const practice = () => shadowing(lines, { top: () => h('button', { class: 'text-btn', type: 'button', onclick: back }, '離開'), done: back, doneLabel: '念完了，回到紀錄' });
      return [h('button', { class: 'text-btn', type: 'button', onclick: showHistory }, '回到紀錄'),
      es(hw.title, 'h1', 'prompt'), h('p', { class: 'hint' }, `${niceName(date)}，${hw.meta['主題'] || ''}`),
      h('section', { class: 'block' }, h('h2', {}, '我的作答'),
        answered.length ? h('ul', { class: 'rows' }, answered.map((q) => h('li', {},
          h('div', { class: 'grow' }, h('div', { lang: q.type === '造句' ? undefined : 'es' }, q.prompt),
            h('small', {}, `你寫的：${q.mine}`), h('br'), h('small', {}, `${q.type === '造句' ? '參考說法' : '答案'}：${q.answers[0] || ''}`)),
          [RESULT.right, RESULT.accent, RESULT.wrong].includes(q.result) ? resultFlower(q.result)
            : h('small', { class: 'side' }, q.result === RESULT.pending && feedback ? '已批改' : q.result))))
          : h('p', { class: 'empty' }, '這份作業還沒作答。')),
      // 還沒答完就不給翻譯
      hw.reading && h('section', { class: 'block' }, h('h2', {}, '閱讀'), es(hw.reading.title, 'p'), passage(hw.reading),
        hw.questions.every((q) => q.block !== '閱讀' || q.result) && translation(hw.reading)),
      lines.length > 0 && h('section', { class: 'block' }, h('h2', {}, '跟讀'),
        h('div', { class: 'stack' }, h('button', { class: 'btn wide', type: 'button', onclick: practice }, `跟讀這份作業的 ${lines.length} 句`))),
      hw.speakingNotes && h('section', { class: 'block' }, h('h2', {}, '口說錯誤整理'), h('pre', { class: 'script' }, hw.speakingNotes)),
      feedback && h('section', { class: 'block' }, h('h2', {}, '批改'), renderNotes(feedback)),
      ];
    });
  }

  async function seed() {
    if (await files.read(homeworkPath(today()))) return;
    // 試用版每天都給同一份範例；換日時重新鋪資料
    files.clear();
    for (const [path, text] of SampleData.build(today(), Review.addDays)) await files.write(path, text);
  }

  async function start() {
    const query = location.search;
    if (query) history.replaceState(null, '', location.pathname); // 登入代碼不留在網址列
    let message;
    try {
      if (await box.finishLogin(query)) localStorage.removeItem(DEMO);
    } catch (e) {
      console.error(e);
      message = query.includes('error=access_denied') ? '你取消了 Dropbox 授權。要登入時再按一次。' : '登入沒有完成。請再試一次。';
    }
    if (message) showWelcome(message);
    else if (localStorage.getItem(DEMO)) await startDemo();
    else await openDropbox();
  }

  start().catch((e) => {
    console.error(e);
    show([h('div', { class: 'empty' }, h('h1', { class: 'prompt zh' }, '網站沒有順利啟動'),
      h('p', { class: 'hint' }, '瀏覽器可能封鎖了網站儲存空間。請關掉無痕模式後再開一次。'))]);
  });
})();
