// 試用模式的檔案，存在瀏覽器裡。方法和 dropbox.js 的檔案存取相同。
(function (root) {
  'use strict';
  const PREFIX = 'letsespanol/';

  // Dropbox 檔案的暫存，讓「單字」「紀錄」不用每次重新下載。用 Cache Storage，不佔 localStorage 的草稿空間。
  // 只是加速用：瀏覽器不支援或空間不夠時，就照常從 Dropbox 讀。
  const CACHE = 'letsespanol-files';
  const cacheUrl = (path) => `https://cache.invalid/${encodeURIComponent(path)}`; // 只當鍵值，不會連線
  const quietly = async (work) => { try { return await work(); } catch (e) { return null; } };
  root.FileCache = {
    get: (path) => quietly(async () => {
      const saved = await (await root.caches.open(CACHE)).match(cacheUrl(path));
      return saved ? { rev: saved.headers.get('rev'), text: await saved.text() } : null;
    }),
    set: (path, { rev, text }) => quietly(async () => {
      await (await root.caches.open(CACHE)).put(cacheUrl(path), new Response(text, { headers: { rev } }));
    }),
    clear: () => quietly(() => root.caches.delete(CACHE)),
  };

  root.LocalFiles = {
    id: 'demo',
    async list(folder) {
      const start = `${PREFIX}${folder}/`;
      return Object.keys(localStorage).filter((k) => k.startsWith(start))
        .map((k) => k.slice(PREFIX.length)).sort();
    },
    async read(path) { return localStorage.getItem(PREFIX + path); },
    async write(path, text) { localStorage.setItem(PREFIX + path, text); },
    async readAll(folder) {
      return Promise.all((await this.list(folder)).map(async (path) => ({ path, text: await this.read(path) })));
    },
    clear() {
      Object.keys(localStorage).filter((k) => k.startsWith(PREFIX))
        .forEach((k) => localStorage.removeItem(k));
    },
  };
})(window);
