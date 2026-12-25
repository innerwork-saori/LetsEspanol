// 作業進度：高第在桂爾公園用的碎磚拼貼（trencadís）。一段波浪長椅，每做完一步就多貼一段。
(function (root) {
  'use strict';
  const WIDTH = 360;
  const HEIGHT = 66;
  const RIM = 9; // 椅背上緣的一排磚
  const WAVE = 8;
  const f = (n) => n.toFixed(1);
  const wave = (x) => WAVE * Math.sin((x / WIDTH) * Math.PI * 4);

  // 固定的亂數，每次打開都是同一張長椅
  function random(seed) {
    let s = seed;
    return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  }

  // 每塊碎磚的中心點和部位。四瓣花是頁首的巴塞隆納之花
  function seeds() {
    const rand = random(1906);
    const out = [];
    const flowers = [45, 135, 225, 315].map((x) => ({ x, y: 38 }));
    const around = (cx, cy, r, n, turn, part) => {
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * 2 * Math.PI;
        out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), part });
      }
    };
    flowers.forEach(({ x, y }, n) => {
      around(x, y, 3.2, 3, 0.4 + n, 'heart');
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        around(x + 15 * Math.cos(a), y + 15 * Math.sin(a), 4.2, 3, a, n % 2 ? 'petal-b' : 'petal-a');
        const gap = a + Math.PI / 4; // 花瓣之間的凹處
        around(x + 14.5 * Math.cos(gap), y + 14.5 * Math.sin(gap), 0, 1, 0, 'field');
        around(x + 23 * Math.cos(gap), y + 23 * Math.sin(gap), 0, 1, 0, 'field');
      }
    });
    for (let x = 5; x < WIDTH; x += 10) out.push({ x: x + rand() * 3 - 1.5, y: RIM / 2, part: 'rim' });
    for (let y = RIM + 5; y < HEIGHT; y += 9.5) {
      for (let x = 4; x < WIDTH; x += 10) {
        const p = { x: x + rand() * 7 - 3.5, y: y + rand() * 5 - 2.5, part: 'field' };
        if (flowers.every((c) => Math.hypot(c.x - p.x, c.y - p.y) > 27)) out.push(p);
      }
    }
    return out;
  }

  // 保留多邊形裡離 a 比離 b 近的部分，邊上留一點縫當水泥
  function cut(shape, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const side = ([x, y]) => ((x - (a.x + b.x) / 2) * dx + (y - (a.y + b.y) / 2) * dy) / length + 0.55;
    return shape.flatMap((p, i) => {
      const q = shape[(i + 1) % shape.length];
      const [sp, sq] = [side(p), side(q)];
      const cross = (sp < 0) !== (sq < 0) ? [[p[0] + ((q[0] - p[0]) * sp) / (sp - sq), p[1] + ((q[1] - p[1]) * sp) / (sp - sq)]] : [];
      return sp < 0 ? [p, ...cross] : cross;
    });
  }

  let shards = null;
  function makeShards() {
    const points = seeds();
    return points.map((a) => {
      const top = a.part === 'rim' ? 0 : RIM + 0.6;
      const bottom = a.part === 'rim' ? RIM - 0.6 : HEIGHT;
      let shape = [[0, top], [WIDTH, top], [WIDTH, bottom], [0, bottom]];
      points.forEach((b) => {
        const sameBand = (a.part === 'rim') === (b.part === 'rim');
        if (b !== a && sameBand && Math.abs(b.x - a.x) < 40) shape = cut(shape, a, b);
      });
      return { ...a, d: shape.length > 2 ? `M${shape.map(([x, y]) => `${f(x)} ${f(y + wave(x))}`).join('L')}Z` : '' };
    });
  }

  function svg(markup) {
    const t = document.createElement('template');
    t.innerHTML = markup;
    return t.content.firstElementChild;
  }

  function bench({ count, laid, label, cls = '' }) {
    shards = shards || makeShards();
    const groups = new Map();
    shards.forEach((s, i) => {
      const step = Math.min(count - 1, Math.floor((s.x / WIDTH) * count));
      const state = step < laid ? `laid ${s.part} tone-${i % 3}` : step === laid ? 'now' : 'bare';
      groups.set(state, (groups.get(state) || '') + s.d);
    });
    const el = svg(`<svg viewBox="-1 ${-WAVE - 1} ${WIDTH + 2} ${HEIGHT + 2 * WAVE + 2}" role="img">${
      [...groups].map(([state, d]) => `<path class="${state}" d="${d}"/>`).join('')}</svg>`);
    el.setAttribute('class', `bench ${cls}`);
    el.setAttribute('aria-label', label || `進度：${laid} / ${count}`);
    return el;
  }

  // 作業進行中的細長進度條，太小了所以只用素面的磚
  function strip(count, laid) {
    const W = 34;
    let tiles = '';
    for (let i = 0; i < count; i++) {
      tiles += `<path class="${i < laid ? 'laid' : i === laid ? 'now' : 'bare'}" d="M${i * W + 2} ${i % 2 ? 5 : 2}L${i * W + 32} ${i % 2 ? 2 : 5}L${i * W + 32} ${i % 2 ? 27 : 30}L${i * W + 2} ${i % 2 ? 30 : 27}Z"/>`;
    }
    const el = svg(`<svg viewBox="0 0 ${count * W} 32" role="img">${tiles}</svg>`);
    el.setAttribute('class', 'strip');
    el.setAttribute('aria-label', `進度：${laid} / ${count}`);
    return el;
  }

  root.Tiles = { bench, strip };
})(window);
