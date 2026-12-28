// Dropbox 登入（OAuth PKCE，不需要伺服器和 App secret）與檔案讀寫。
(function (root) {
  'use strict';

  const AUTH = 'letsespanol:auth';
  const LOGIN = 'letsespanol:login';
  const FOLDER = 'letsespanol:folder'; // 上次用的資料夾，只用來提早檢查它還在不在
  const CONFIG = '/letsespanol.json'; // 存選定的資料夾，換裝置時不用重選
  const FOLDERS = ['作業', '批改', '單字', '動詞', '週報'];
  const SCOPES = 'files.metadata.read files.content.read files.content.write';

  class DropboxError extends Error {
    constructor(kind, detail) { super(`${kind}: ${detail}`); this.kind = kind; } // auth / conflict / not_found / network / other
  }

  // 標頭只能放 ASCII，中文要轉成 \uXXXX
  const headerJson = (v) => JSON.stringify(v)
    .replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const base64url = (bytes) => btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = () => base64url(crypto.getRandomValues(new Uint8Array(48)));

  async function mapLimit(list, limit, work) {
    const out = new Array(list.length);
    let n = 0;
    await Promise.all(Array.from({ length: Math.min(limit, list.length) }, async () => {
      while (n < list.length) { const i = n++; out[i] = await work(list[i]); }
    }));
    return out;
  }

  const noStore = { get: async () => null, set: async () => {}, clear: async () => {} };

  // store：這台裝置上的檔案暫存（storage.js 的 FileCache）。版本和 Dropbox 相同才會使用
  function create({ appKey, storage, session, fetch, store = noStore, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
    let auth = JSON.parse(storage.getItem(AUTH) || 'null'); // { refresh, access, expires }
    let refreshing = null;
    let base = '';
    let schedule = '';
    const revs = new Map(); // 讀到的版本；寫入時版本不符就拒絕，不會蓋掉別處的修改
    const cache = new Map(); // 路徑 → { rev, text }

    function saveAuth(next) {
      auth = next;
      if (next) storage.setItem(AUTH, JSON.stringify(next));
      else storage.removeItem(AUTH);
    }

    // 不留下這個帳號的內容
    function forget() {
      revs.clear();
      cache.clear();
      return store.clear();
    }

    function remember(path, rev, text) {
      revs.set(path, rev);
      cache.set(path, { rev, text });
      if (auth) store.set(`${base}/${path}`, { rev, text }); // 不用等它存完
    }

    async function send(url, options) {
      try { return await fetch(url, options); } catch (e) { throw new DropboxError('network', e.message); }
    }

    async function requestToken(params) {
      const res = await send('https://api.dropboxapi.com/oauth2/token', {
        method: 'POST', body: new URLSearchParams({ client_id: appKey, ...params }),
      });
      if (res.status >= 500 || res.status === 429) throw new DropboxError('network', res.status);
      if (!res.ok) throw new DropboxError('auth', await res.text());
      return res.json();
    }

    async function login(redirectUri) {
      const verifier = random();
      const state = random();
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      session.setItem(LOGIN, JSON.stringify({ verifier, state, redirectUri }));
      return `https://www.dropbox.com/oauth2/authorize?${new URLSearchParams({
        client_id: appKey, response_type: 'code', token_access_type: 'offline', scope: SCOPES,
        code_challenge: base64url(new Uint8Array(digest)), code_challenge_method: 'S256',
        redirect_uri: redirectUri, state,
      })}`;
    }

    // 從 Dropbox 回來時網址會帶 code。回傳是否處理了登入。
    async function finishLogin(query) {
      const params = new URLSearchParams(query);
      if (!params.has('state') || !(params.has('code') || params.has('error'))) return false;
      const pending = JSON.parse(session.getItem(LOGIN) || 'null');
      session.removeItem(LOGIN);
      if (!pending || pending.state !== params.get('state')) throw new DropboxError('auth', 'state 不符');
      if (params.has('error')) throw new DropboxError('auth', params.get('error'));
      const t = await requestToken({
        grant_type: 'authorization_code', code: params.get('code'),
        code_verifier: pending.verifier, redirect_uri: pending.redirectUri,
      });
      saveAuth({ refresh: t.refresh_token, access: t.access_token, expires: Date.now() + t.expires_in * 1000 });
      return true;
    }

    async function accessToken(force) {
      if (!auth) throw new DropboxError('auth', '尚未登入');
      if (!force && auth.expires > Date.now() + 60000) return auth.access;
      refreshing = refreshing || (async () => {
        try {
          const t = await requestToken({ grant_type: 'refresh_token', refresh_token: auth.refresh });
          saveAuth({ ...auth, access: t.access_token, expires: Date.now() + t.expires_in * 1000 });
        } catch (e) {
          if (e.kind === 'auth') { saveAuth(null); storage.removeItem(FOLDER); await forget(); }
          throw e;
        } finally { refreshing = null; }
      })();
      await refreshing;
      return auth.access;
    }

    async function call(url, makeOptions) {
      let renewed = false;
      for (let attempt = 0; ; attempt++) {
        const token = await accessToken(false);
        const options = makeOptions();
        options.method = 'POST';
        options.headers = { ...options.headers, Authorization: `Bearer ${token}` };
        const res = await send(url, options);
        if (res.ok) return res;
        if (res.status === 401 && !renewed) {
          renewed = true;
          await accessToken(true);
          continue;
        }
        if ((res.status === 429 || res.status >= 500) && attempt < 4) {
          await wait((Number(res.headers.get('Retry-After')) || 2 ** attempt * 0.5) * 1000);
          continue;
        }
        const detail = await res.text();
        const kind = res.status === 401 ? 'auth'
          : res.status === 409 && detail.includes('not_found') ? 'not_found'
            : res.status === 409 && detail.includes('conflict') ? 'conflict'
              : res.status === 429 || res.status >= 500 ? 'network' : 'other';
        throw new DropboxError(kind, `${res.status} ${detail}`);
      }
    }

    const rpc = async (name, args) => (await call(`https://api.dropboxapi.com/2/${name}`, () => ({
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args),
    }))).json();

    async function download(path) {
      try {
        const res = await call('https://content.dropboxapi.com/2/files/download', () => ({
          headers: { 'Dropbox-API-Arg': headerJson({ path }) },
        }));
        const text = await res.text();
        return { text, rev: JSON.parse(res.headers.get('Dropbox-API-Result')).rev };
      } catch (e) {
        if (e.kind === 'not_found') return null;
        throw e;
      }
    }

    async function upload(path, text, rev) {
      const res = await call('https://content.dropboxapi.com/2/files/upload', () => ({
        headers: {
          'Content-Type': 'application/octet-stream',
          'Dropbox-API-Arg': headerJson({ path, mode: rev ? { '.tag': 'update', update: rev } : 'add', autorename: false, mute: true }),
        },
        body: text,
      }));
      return (await res.json()).rev;
    }

    async function entries(path, recursive) {
      try {
        let page = await rpc('files/list_folder', { path, recursive });
        const all = [...page.entries];
        while (page.has_more) {
          page = await rpc('files/list_folder/continue', { cursor: page.cursor });
          all.push(...page.entries);
        }
        return all;
      } catch (e) {
        if (e.kind === 'not_found') return [];
        throw e;
      }
    }

    async function makeFolder(path) {
      try { await rpc('files/create_folder_v2', { path, autorename: false }); } catch (e) {
        if (e.kind !== 'conflict') throw e; // 已經有同名資料夾
      }
    }

    async function markdownIn(folder) {
      const found = (await entries(`${base}/${folder}`, true))
        .filter((e) => e['.tag'] === 'file' && e.name.endsWith('.md'))
        .map((e) => ({ path: e.path_display.slice(base.length + 1), rev: e.rev }));
      return found.sort((a, b) => (a.path < b.path ? -1 : 1));
    }

    async function read(path) {
      const file = await download(`${base}/${path}`);
      if (!file) { revs.delete(path); return null; }
      remember(path, file.rev, file.text);
      return file.text;
    }

    // 剛列出的版本和暫存的相同就不用下載
    async function readVersion(path, rev) {
      let saved = cache.get(path);
      if (!saved || saved.rev !== rev) saved = await store.get(`${base}/${path}`);
      if (!saved || saved.rev !== rev) return await read(path) || '';
      revs.set(path, rev);
      cache.set(path, saved);
      return saved.text;
    }

    async function folderExists(path) {
      if (!path) return true; // App folder 本身
      try { return (await rpc('files/get_metadata', { path }))['.tag'] === 'folder'; } catch (e) {
        if (e.kind === 'not_found') return false;
        throw e;
      }
    }

    // letsespanol.json：選定的資料夾，和使用者設定排程了沒
    async function readConfig() {
      const file = await download(CONFIG);
      let data = null;
      try { data = file && JSON.parse(file.text); } catch (e) { /* 內容壞掉就當成沒選過 */ }
      return { data: data && typeof data === 'object' ? data : {}, rev: file && file.rev };
    }

    async function saveConfig(changes) {
      const { data, rev } = await readConfig();
      const saved = { ...data, ...changes };
      await upload(CONFIG, JSON.stringify(saved, null, 2), rev);
      schedule = saved.schedule || '';
    }

    return {
      get id() { return `dropbox${base}`; },
      get folder() { return base; },
      get schedule() { return schedule; }, // on：設定好了；off：不用自動出題；空字串：還沒決定
      setSchedule: (value) => saveConfig({ schedule: value }),
      signedIn: () => !!auth,
      login,
      finishLogin,

      async logout() {
        try { await rpc('auth/token/revoke', null); } catch (e) { /* 連不上也要能在這台裝置登出 */ }
        saveAuth(null);
        storage.removeItem(FOLDER);
        base = '';
        schedule = '';
        await forget();
      },

      // 讀回之前選的資料夾；沒選過或已被刪除時回傳 false
      async loadFolder() {
        // 讀設定的同時先檢查上次的資料夾，猜對就少等一輪
        const guess = storage.getItem(FOLDER);
        const early = guess ? folderExists(guess) : null;
        if (early) early.catch(() => {}); // 猜錯時不會用到它的結果
        const { data } = await readConfig();
        const { folder } = data;
        schedule = data.schedule || '';
        if (typeof folder !== 'string') return false;
        if (!await (early && folder === guess ? early : folderExists(folder))) return false;
        base = folder;
        storage.setItem(FOLDER, folder);
        return true;
      },

      async chooseFolder(folder) {
        for (const name of FOLDERS) await makeFolder(`${folder}/${name}`);
        await saveConfig({ folder });
        await forget();
        base = folder;
        storage.setItem(FOLDER, folder);
      },

      async subfolders(path) {
        return (await entries(path, false)).filter((e) => e['.tag'] === 'folder')
          .map((e) => ({ name: e.name, path: e.path_display }))
          .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
      },
      makeFolder,

      async list(folder) { return (await markdownIn(folder)).map((f) => f.path); },
      read,
      async readAll(folder) {
        return mapLimit(await markdownIn(folder), 6, async ({ path, rev }) => ({ path, text: await readVersion(path, rev) }));
      },
      async write(path, text) { remember(path, await upload(`${base}/${path}`, text, revs.get(path)), text); },
    };
  }

  const api = { create, DropboxError, FOLDERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Dropbox = api;
})(typeof window !== 'undefined' ? window : globalThis);
