(function () {
  'use strict';
  const box = Dropbox.create({
    appKey: window.DROPBOX_APP_KEY, storage: localStorage, session: sessionStorage,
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

  function playButton(text) {
    return h('button', {
      class: 'play', type: 'button', 'aria-label': `播放：${text}`,
      onclick: () => speak(text, () => toast('無法播放。請確認這台裝置有西班牙語音。')),
    }, svg('0 0 24 24', '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'));
  }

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
  const homeworkPath = (date) => `作業/${date.slice(0, 4)}/${date.slice(5, 7)}/${date}.md`;
  const dateOf = (path) => path.split('/').pop().replace('.md', '');
  function niceDate(date) {
    const [y, m, d] = date.split('-').map(Number);
    return new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date(y, m - 1, d));
  }

  // ---- 作業流程：複習 → 單字 → 動詞 → 新題目 → 口說 ----
  let lesson = null; // { path, date, text, hw, steps, index }

  function buildSteps(hw) {
    const ask = (review) => hw.questions.filter((q) => (q.block === '複習') === review)
      .map((q) => ({ kind: 'question', id: q.id }));
    return [
      ...ask(true),
      ...hw.words.map((word) => ({ kind: 'word', word })),
      ...hw.verbs.map((verb) => ({ kind: 'verb', verb })),
      ...ask(false),
      ...(hw.speaking ? [{ kind: 'speaking' }] : []),
    ];
  }

  // 接續上次進度：回到第一題還沒答的；題目前面有單字或動詞卡就從卡片開始
  function resumeIndex(hw, steps) {
    if (hw.meta['狀態'] === '完成') return steps.length;
    const done = new Set(hw.questions.filter((q) => q.result).map((q) => q.id));
    const isOpen = (s) => s.kind === 'question' && !done.has(s.id);
    let i = steps.findIndex(isOpen);
    if (i < 0) {
      const last = steps.map((s) => s.kind).lastIndexOf('question');
      return done.size ? last + 1 : 0;
    }
    while (i > 0 && ['word', 'verb'].includes(steps[i - 1].kind)) i -= 1;
    return i;
  }

  async function openLesson(date) {
    const path = homeworkPath(date);
    const text = await files.read(path);
    if (!text) return null;
    const hw = Markdown.parseHomework(text);
    const steps = buildSteps(hw);
    return { path, date, text, hw, steps, index: resumeIndex(hw, steps) };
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
    const screens = { word: wordScreen, verb: verbScreen, question: questionScreen, speaking: speakingScreen };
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

  function verbScreen({ verb }) {
    show([lessonTop(),
      h('p', { class: 'task' }, '今天的動詞'),
      h('div', { class: 'word-head' }, es(verb.verb, 'h1'), playButton(verb.verb)),
      h('p', { class: 'meaning' }, verb.meaning),
      h('p', { class: 'hint' }, verb.focus),
      verb.tenses.map((t) => h('section', { class: 'block' }, h('h2', {}, t.name),
        h('table', { class: 'forms' }, h('tbody', {}, t.forms.map((f, i) =>
          h('tr', {}, h('th', { scope: 'row', lang: 'es' }, PRONOUNS[i]), h('td', { lang: 'es' }, f))))))),
      exampleLine(verb.example, verb.exampleZh),
    ], dock(nextButton('開始練習')));
  }

  // 把 ___ 換成底線或答案
  function promptNodes(prompt, fill) {
    const parts = prompt.split(/_{3,}/);
    return parts.flatMap((p, i) => (i ? [h('span', { class: 'gap', 'aria-label': fill ? undefined : '空格' }, fill || '\u00a0'), p] : [p]));
  }

  function questionScreen(step) {
    const q = lesson.hw.questions.find((x) => x.id === step.id);
    const writing = q.type === '造句';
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
      const insert = (ch) => {
        input.setRangeText(ch, input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input'));
      };
      const accents = h('div', { class: 'accents', role: 'group', 'aria-label': '插入特殊字母' },
        [...`áéíóúüñ${writing ? '¿¡' : ''}`].map((ch) => h('button', {
          type: 'button', lang: 'es',
          onpointerdown: (e) => e.preventDefault(), // 保持鍵盤開著
          onclick: () => insert(ch),
        }, ch)));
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
      verdict.replaceChildren(verdictBox(q, answer, result));
      const go = nextButton('下一步');
      document.querySelector('.dock > div').replaceChildren(go);
      go.focus({ preventScroll: true });
      verdict.scrollIntoView({ block: 'nearest' });
    }

    show([lessonTop(), h('p', { class: 'task' }, TASKS[q.type] || '作答'), prompt,
      q.hint && h('p', { class: 'hint' }, `提示：${q.hint}`), control, verdict], dock(skip, check));
    focusTarget.focus({ preventScroll: true });
  }

  function verdictBox(q, answer, result) {
    const model = q.answers[0] || '';
    const full = q.type === '造句' ? model : q.prompt.replace(/_{3,}/, model);
    let kind = 'wrong';
    let title = answer ? '答錯了' : `答案是 ${model}`;
    if (result === RESULT.right) { kind = 'right'; title = '答對了'; }
    if (result === RESULT.accent) { kind = 'accent'; title = `答對了，注意重音：${model}`; }
    if (result === RESULT.pending) { kind = 'pending'; title = '已存下，明天會有批改'; }
    if (result === RESULT.wrong && answer && Grading.onlyAccentWrong(q, answer)) title = `只差重音：${model}`;
    if (q.type === '造句' && !answer) title = '可以這樣說';
    return h('div', { class: `verdict ${kind}` },
      h('h2', {}, title),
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
    }, '完成今天的作業');
    show([lessonTop(),
      h('h1', { class: 'prompt zh' }, '開口聊一聊'),
      h('p', { class: 'hint' }, '把提示詞貼到你的 AI，用語音模式聊大約 5 分鐘。'),
      h('div', { class: 'stack' }, copyButton),
      h('pre', { class: 'script', tabindex: '0', 'aria-label': '提示詞內容' }, lesson.hw.speaking),
      h('div', { class: 'block' },
        h('label', { for: 'notes' }, '貼回 AI 的錯誤整理（可以不填）'),
        h('p', { class: 'hint' }, '明天會針對這些地方出題。'), notes),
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

  function showResult() {
    show([
      h('h1', { class: 'prompt zh' }, '今天的路鋪好了'),
      h('p', { class: 'hint' }, scoreLine(lesson.hw)),
      Tiles.floor({ rows: [3, 4, 5, 4, 3], laid: 19, cls: 'paved', label: '鋪滿海星、章魚和菊石圖案的六角磚' }),
      nextSteps(lesson.hw),
      missedList(lesson.hw),
    ], dock(h('button', { class: 'btn main', type: 'button', onclick: showToday }, '回到今天')));
  }

  // 做完之後：誰批改、什麼時候、使用者要做什麼
  function nextSteps(hw) {
    const step = (when, what) => h('li', {}, h('strong', {}, when), h('span', {}, what));
    if (isDemo()) {
      return h('section', { class: 'block next' }, h('h2', {}, '接下來'),
        h('p', {}, '試用版到這裡結束，不會批改造句。改用 Dropbox 登入並設定每日出題後，AI 每天會批改並出新作業。'));
    }
    const test = hw.meta['種類'] === '程度測驗';
    return h('section', { class: 'block next' }, h('h2', {}, '接下來'), h('ol', {},
      step('現在', '今天完成了，不用自己找 AI 批改。作答已存進 Dropbox，可以關掉網頁。'),
      step('明天早上 6 點', test ? 'AI 會自動批改測驗、判定你的程度，再出第一份適合你的作業。'
        : 'AI 會自動批改造句，再依今天的表現出新作業。'),
      step('明天打開網站', `先看「今天」頁下方的批改${test ? '和程度' : ''}，再開始新作業。`)));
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
        const full = q.prompt.replace(/_{3,}/, q.answers[0]);
        return h('li', {}, h('div', { class: 'grow' }, es(full, 'div'), h('small', {}, `你寫的：${q.mine}`)), playButton(full));
      })));
  }

  // ---- 分頁：今天、單字、紀錄 ----
  function tabs(current) {
    const list = [['今天', showToday], ['單字', showCards], ['紀錄', showHistory]];
    return h('nav', { class: 'dock tabs', 'aria-label': '主選單' }, h('div', {}, list.map(([name, go]) =>
      h('button', { type: 'button', 'aria-current': name === current ? 'page' : undefined, onclick: go }, name))));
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

  async function latestFeedback(date) {
    const paths = (await files.list('批改')).filter((p) => dateOf(p) < date);
    const path = paths.pop();
    return path ? { date: dateOf(path), text: await files.read(path) } : null;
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
      const date = today();
      const [opened, feedback] = await Promise.all([openLesson(date), latestFeedback(date)]);
      lesson = opened;
      return todayParts(date, feedback);
    }, () => { onToday = true; todayLoadedAt = Date.now(); });
  }

  // 手機切回這一頁時更新，才會看到新作業和另一台裝置的進度
  let todayLoadedAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && onToday && Date.now() - todayLoadedAt > 60000) showToday();
  });

  function todayParts(date, feedback) {
    const parts = [street(), h('div', { class: 'topline' }, h('span', {}, niceDate(date)), lesson && h('span', {}, `程度 ${lesson.hw.meta['程度'] || ''}`))];
    if (lesson) {
      const { hw, steps, index } = lesson;
      const finished = index >= steps.length;
      const review = hw.questions.filter((q) => q.block === '複習').length;
      const intro = Markdown.scan(lesson.text);
      const lead = intro.lines.slice(intro.metaEnd + 1, intro.sections[0] ? intro.sections[0].start : undefined)
        .filter((l) => l.trim() && !l.startsWith('# ')).join(' ');
      const label = finished ? '看今天的結果' : index > 0 ? '繼續作業' : '開始作業';
      parts.push(
        h('header', { class: 'title' }, es(hw.title, 'h1'), h('p', {}, hw.meta['主題'])),
        h('p', { class: 'lead' }, lead),
        Tiles.floor({ rows: Tiles.threeRows(steps.length), laid: Math.min(index, steps.length), current: !finished }),
        h('p', { class: 'hint' }, finished ? scoreLine(hw)
          : `今天有 ${[[review, '題複習'], [hw.words.length, '個新單字'], [hw.verbs.length, '個動詞'], [hw.questions.length - review, '題練習']]
            .filter(([n]) => n).map(([n, unit]) => `${n} ${unit}`).join('、')}${hw.speaking ? '，最後開口聊一段' : ''}。`),
        h('div', { class: 'stack' }, h('button', { class: 'btn main wide', type: 'button', onclick: showStep }, label)),
        finished && nextSteps(hw));
    } else {
      const add = h('button', { class: 'btn', type: 'button', onclick: () => guarded(add, addSample) }, '放一份範例作業進去');
      parts.push(h('div', { class: 'empty' }, h('h1', { class: 'prompt zh' }, '今天的作業還沒產生'),
        h('p', { class: 'hint' }, '設定每日出題後，AI 會在每天早上 6 點放一份新作業。也可以先放一份範例，試試存檔和同步。'),
        h('div', { class: 'stack' }, h('button', { class: 'btn main', type: 'button', onclick: showSetup }, '設定每日出題'), add)));
    }
    if (feedback) parts.push(h('section', { class: 'block' }, h('h2', {}, `${niceDate(feedback.date)}的批改`), renderNotes(feedback.text)));
    parts.push(isDemo()
      ? h('div', { class: 'footer' }, h('p', {}, '試用版：內容是範例，作答只存在這台裝置的瀏覽器。'),
        h('button', { class: 'text-btn', type: 'button', onclick: resetDemo }, '清除試用紀錄，重新開始'),
        h('button', { class: 'text-btn', type: 'button', onclick: leaveDemo }, '改用 Dropbox'))
      : h('div', { class: 'footer' }, h('p', {}, `作業存在 Dropbox 的 ${folderName(box.folder)}`),
        h('button', { class: 'text-btn', type: 'button', onclick: showSetup }, '設定每日出題'),
        h('button', { class: 'text-btn', type: 'button', onclick: showFolders }, '更換資料夾'),
        h('button', { class: 'text-btn', type: 'button', onclick: logout }, '登出')));
    return parts;
  }

  // 只寫入範例的今日作業，不放昨天的紀錄和舊卡片
  async function addSample() {
    const path = homeworkPath(today());
    const [, text] = SampleData.build(today(), Review.addDays).find(([p]) => p === path);
    try { await files.write(path, text); } catch (e) { if (e.kind !== 'conflict') throw e; }
    await showToday();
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
      return [
        h('button', { class: 'text-btn', type: 'button', onclick: showToday }, '回到今天'),
        h('h1', { class: 'prompt zh' }, '設定每日出題'),
        h('section', { class: 'block' }, h('h2', {}, '1. 把出題規則放進 Dropbox'),
          h('p', {}, state === 'missing' ? '會建立「出題規則.md」和「設定.md」。AI 每天照著規則出題，你可以在設定裡指定主題和份量。'
            : state === 'same' ? '已經放好，是最新的版本。想改主題或份量，請編輯 Dropbox 裡的「設定.md」。'
              : 'Dropbox 裡的規則和網站的版本不同，可能是你改過，或網站有新版。沒有問題就不用更換。'),
          state !== 'same' && h('div', { class: 'stack' }, put)),
        h('section', { class: 'block' }, h('h2', {}, '2. 建立每天早上 6 點的排程'),
          h('p', {}, '複製提示詞，貼到已經連接 Dropbox 的 Claude。'),
          h('div', { class: 'stack' }, copyPrompt),
          h('pre', { class: 'script', tabindex: '0', 'aria-label': '排程提示詞' }, prompt)),
        h('section', { class: 'block' }, h('h2', {}, '3. 先手動跑一次'),
          h('p', {}, '請 Claude 立刻執行一次排程，再回到「今天」。第一份作業是 15 題的程度測驗，隔天開始依照你的程度出題。'),
          h('p', { class: 'hint' }, '今天如果已經有作業（包括範例），AI 不會重出，要等到隔天。')),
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
      h('header', { class: 'title' }, es('LetsEspanol', 'h1'), h('p', {}, '每天 15 分鐘，跟西班牙人聊起來')),
      message && h('p', { class: 'verdict accent', role: 'alert' }, message),
      h('p', { class: 'lead' }, '作業和學習紀錄都存在你的 Dropbox。這個網站只能讀寫自己的專用資料夾，看不到你的其他檔案。'),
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
          cards.length ? h('ul', { class: 'rows' }, cards.map((c) => h('li', {},
            h('div', { class: 'grow' }, es(c.name, 'div'), h('small', {}, c.meta['意思'] || '')),
            h('small', { class: 'side' }, Review.isDue(c.meta, date) ? '該複習了' : `${c.meta['下次複習'].slice(5).replace('-', '/')} 複習`),
            playButton(c.name)))) : h('p', { class: 'empty' }, '做完第一份作業後，這裡會出現學過的字。')))];
    });
  }

  function showHistory() {
    return load(tabs('紀錄'), async () => {
      const items = (await files.readAll('作業')).reverse().map(({ path, text }) => ({ date: dateOf(path), hw: Markdown.parseHomework(text) }));
      return [h('h1', { class: 'prompt zh' }, '做過的作業'),
        items.length ? h('ul', { class: 'rows block' }, items.map(({ date, hw }) => h('li', {},
          h('button', { class: 'row', type: 'button', onclick: () => showRecord(date) },
            h('span', { class: 'grow' }, es(hw.title, 'div'), h('small', {}, niceDate(date))),
            h('small', { class: 'side' }, hw.meta['狀態'] || '未開始')))))
          : h('p', { class: 'empty block' }, '還沒有作業。')];
    });
  }

  function showRecord(date) {
    return load(tabs('紀錄'), async () => {
      const [text, feedback] = await Promise.all([files.read(homeworkPath(date)), files.read(`批改/${date}.md`)]);
      const hw = Markdown.parseHomework(text || '');
      const answered = hw.questions.filter((q) => q.result);
      return [h('button', { class: 'text-btn', type: 'button', onclick: showHistory }, '回到紀錄'),
      es(hw.title, 'h1', 'prompt'), h('p', { class: 'hint' }, `${niceDate(date)}，${hw.meta['主題'] || ''}`),
      h('section', { class: 'block' }, h('h2', {}, '我的作答'),
        answered.length ? h('ul', { class: 'rows' }, answered.map((q) => h('li', {},
          h('div', { class: 'grow' }, h('div', { lang: q.type === '造句' ? undefined : 'es' }, q.prompt),
            h('small', {}, `你寫的：${q.mine}`), h('br'), h('small', {}, `${q.type === '造句' ? '參考說法' : '答案'}：${q.answers[0] || ''}`)),
          h('small', { class: `side ${q.result === RESULT.wrong ? 'wrong-text' : q.result === RESULT.pending ? '' : 'right-text'}` },
            q.result === RESULT.pending && feedback ? '已批改' : q.result))))
          : h('p', { class: 'empty' }, '這份作業還沒作答。')),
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
    Tiles.install();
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
