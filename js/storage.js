// 試用模式的檔案，存在瀏覽器裡。方法和 dropbox.js 的檔案存取相同。
(function (root) {
  'use strict';
  const PREFIX = 'letsespanol/';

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
