const test = require('node:test');
const assert = require('node:assert/strict');
const Dropbox = require('../js/dropbox.js');
const M = require('../js/markdown.js');
const R = require('../js/review.js');
const Sample = require('../js/sample-data.js');

function memory() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
}
const reply = (status, body, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });

function setup(handler, store) {
  const calls = [];
  const storage = memory();
  storage.setItem('letsespanol:auth', JSON.stringify({ refresh: 'R', access: 'A', expires: Date.now() + 1e7 }));
  const box = Dropbox.create({
    appKey: 'KEY', storage, session: memory(), store, wait: async () => {},
    fetch: async (url, o) => { calls.push({ url, o }); return handler(url, o, calls.length); },
  });
  return { box, calls, storage };
}

test('登入：PKCE 參數、換 token、state 不符要拒絕', async () => {
  const { box, calls, storage } = setup(() => reply(200, { access_token: 'A2', refresh_token: 'R2', expires_in: 100 }));
  const url = new URL(await box.login('http://localhost:8765/'));
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('token_access_type'), 'offline');
  const state = url.searchParams.get('state');
  assert.equal(await box.finishLogin(''), false);
  assert.equal(await box.finishLogin(`?code=C&state=${state}`), true);
  assert.equal(calls[0].o.body.get('client_id'), 'KEY');
  assert.ok(calls[0].o.body.get('code_verifier').length >= 43);
  assert.equal(JSON.parse(storage.getItem('letsespanol:auth')).refresh, 'R2');
  await box.login('http://localhost:8765/');
  await assert.rejects(box.finishLogin('?code=C&state=other'), { kind: 'auth' });
});

test('中文路徑放進標頭時轉成 ASCII；寫入帶上讀到的版本', async () => {
  const { box, calls } = setup((url) => (url.includes('download')
    ? reply(200, 'hola', { 'Dropbox-API-Result': '{"rev":"r1"}' }) : reply(200, { rev: 'r2' })));
  assert.equal(await box.read('單字/el móvil.md'), 'hola');
  const arg = calls[0].o.headers['Dropbox-API-Arg'];
  assert.match(arg, /^[\x20-\x7e]+$/);
  assert.equal(JSON.parse(arg).path, '/單字/el móvil.md');
  await box.write('單字/el móvil.md', 'x');
  await box.write('單字/el móvil.md', 'y');
  assert.equal(JSON.parse(calls[1].o.headers['Dropbox-API-Arg']).mode.update, 'r1');
  assert.equal(JSON.parse(calls[2].o.headers['Dropbox-API-Arg']).mode.update, 'r2');
});

test('錯誤：不存在回傳 null、衝突、斷線、限流重試', async () => {
  assert.equal(await setup(() => reply(409, { error_summary: 'path/not_found/..' })).box.read('a.md'), null);
  await assert.rejects(setup(() => reply(409, { error_summary: 'path/conflict/file/.' })).box.write('a.md', ''), { kind: 'conflict' });
  await assert.rejects(setup(() => { throw new TypeError('Failed to fetch'); }).box.read('a.md'), { kind: 'network' });
  const s = setup((u, o, n) => (n < 3 ? reply(429, '') : reply(200, { rev: 'r' })));
  await s.box.write('a.md', '');
  assert.equal(s.calls.length, 3);
});

test('token 過期會自動更新一次；授權被撤銷時登出', async () => {
  const s = setup((url, o) => {
    if (url.includes('oauth2/token')) return reply(200, { access_token: 'NEW', expires_in: 1000 });
    return o.headers.Authorization === 'Bearer NEW' ? reply(200, { rev: 'r' }) : reply(401, '');
  });
  await Promise.all([s.box.write('a.md', ''), s.box.write('b.md', '')]);
  const bad = setup((url) => (url.includes('oauth2/token') ? reply(400, 'invalid_grant') : reply(401, '')));
  await assert.rejects(bad.box.read('a.md'), { kind: 'auth' });
  assert.equal(bad.box.signedIn(), false);
});

test('合併兩台裝置的作答：互相補上，不覆蓋已有答案', () => {
  const raw = new Map(Sample.build('2026-12-25', R.addDays)).get('作業/2026/12/2026-12-25.md');
  const put = (t, id, mine, result) => M.setField(M.setField(t, '題目', id, '我的答案', mine), '題目', id, '結果', result);
  const remote = put(raw, '1', 'móvil', '對');
  let local = M.setMeta(put(put(raw, '1', 'coche', '錯'), '2', 'Vale', '對'), '狀態', '進行中');
  local = M.setQuotedSection(local, '口說錯誤整理', 'nota');
  const hw = M.parseHomework(M.mergeAnswers(remote, local));
  assert.equal(hw.questions[0].mine, 'móvil');
  assert.equal(hw.questions[1].mine, 'Vale');
  assert.equal(hw.meta['狀態'], '進行中');
  assert.equal(hw.speakingNotes, 'nota');
  assert.equal(M.mergeAnswers(remote, remote), remote);
});

test('排程狀態存在 letsespanol.json，和資料夾互不覆蓋', async () => {
  let saved = null;
  const handler = (url, o) => {
    if (url.includes('files/download')) return saved ? reply(200, saved, { 'Dropbox-API-Result': '{"rev":"r"}' }) : reply(409, { error_summary: 'path/not_found/..' });
    if (url.includes('files/upload')) { saved = o.body; return reply(200, { rev: 'r' }); }
    return reply(200, { '.tag': 'folder' });
  };
  const { box } = setup(handler);
  assert.equal(await box.loadFolder(), false);
  await box.chooseFolder('/a');
  assert.equal(box.schedule, '');
  await box.setSchedule('on');
  await box.chooseFolder('/b');
  assert.deepEqual(JSON.parse(saved), { folder: '/b', schedule: 'on' });
  const other = setup(handler).box;
  assert.equal(await other.loadFolder(), true);
  assert.equal(other.folder, '/b');
  assert.equal(other.schedule, 'on');
});

test('讀過的檔案留在裝置上：版本沒變就不下載，變了才下載，登出時清掉', async () => {
  const saved = new Map();
  const store = { get: async (k) => saved.get(k) || null, set: async (k, v) => { saved.set(k, v); }, clear: async () => saved.clear() };
  const remote = { 'a.md': ['r1', 'uno'], 'b.md': ['r1', 'dos'] };
  const handler = (url, o) => {
    if (url.includes('list_folder')) {
      return reply(200, { has_more: false, entries: Object.entries(remote).map(([name, [rev]]) => ({ '.tag': 'file', name, path_display: `/單字/${name}`, rev })) });
    }
    if (url.includes('files/download')) {
      const [rev, text] = remote[JSON.parse(o.headers['Dropbox-API-Arg']).path.split('/').pop()];
      return reply(200, text, { 'Dropbox-API-Result': JSON.stringify({ rev }) });
    }
    return reply(200, { rev: 'r9' });
  };
  const downloads = (s) => s.calls.filter((c) => c.url.includes('files/download')).length;
  const first = setup(handler, store);
  await first.box.readAll('單字');
  assert.equal(downloads(first), 2);

  remote['b.md'] = ['r2', 'tres'];
  const reopened = setup(handler, store); // 重新打開網站
  assert.deepEqual((await reopened.box.readAll('單字')).map((f) => f.text), ['uno', 'tres']);
  assert.equal(downloads(reopened), 1);
  await reopened.box.write('單字/a.md', 'cuatro'); // 從暫存讀到的也要帶版本
  assert.equal(JSON.parse(reopened.calls.at(-1).o.headers['Dropbox-API-Arg']).mode.update, 'r1');
  remote['a.md'] = ['r9', 'cuatro'];
  assert.equal((await reopened.box.readAll('單字'))[0].text, 'cuatro');
  assert.equal(downloads(reopened), 1); // 自己剛寫的不用再下載

  await reopened.box.logout();
  assert.equal(saved.size, 0);
});

test('上次的資料夾提早檢查：猜錯時以設定檔為準，被刪掉就重選', async () => {
  let folder = '/a';
  const gone = new Set();
  const { box, storage } = setup((url, o) => {
    if (url.includes('files/download')) return reply(200, JSON.stringify({ folder }), { 'Dropbox-API-Result': '{"rev":"r"}' });
    return gone.has(JSON.parse(o.body).path) ? reply(409, { error_summary: 'path/not_found/..' }) : reply(200, { '.tag': 'folder' });
  });
  assert.equal(await box.loadFolder(), true);
  assert.equal(storage.getItem('letsespanol:folder'), '/a');
  folder = '/b';
  gone.add('/a');
  assert.equal(await box.loadFolder(), true);
  assert.equal(box.folder, '/b');
  gone.add('/b');
  assert.equal(await box.loadFolder(), false);
});
