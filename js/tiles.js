// 格拉西亞大道的六角磚。海星和章魚畫在六個角上，三塊磚相鄰才拼得完整；中央是菊石。
(function (root) {
  'use strict';
  const R = 20; // 中心到角的距離
  const W = R * Math.sqrt(3);
  const ROW = R * 1.5;
  const f = (n) => n.toFixed(2);
  const polar = (r, a) => `${f(r * Math.cos(a))} ${f(r * Math.sin(a))}`;
  const corner = (k, r = R) => [r * Math.cos((k * 60 - 90) * Math.PI / 180), r * Math.sin((k * 60 - 90) * Math.PI / 180)];
  const hexagon = (r) => `M${[0, 1, 2, 3, 4, 5].map((k) => corner(k, r).map(f).join(' ')).join('L')}Z`;

  function starfish() {
    const step = Math.PI / 5;
    let d = '';
    for (let i = 0; i < 5; i++) {
      const a = i * 2 * step - Math.PI / 2;
      d += `${i ? '' : `M${polar(3.2, a - step)}`}Q${polar(4.6, a - step * 0.35)} ${polar(9.4, a + 0.12)}Q${polar(5.4, a + step * 0.5)} ${polar(3.2, a + step)}`;
      d += `M${polar(1.4, a)}L${polar(6.2, a + 0.06)}M${polar(3.2, a + step)}`;
    }
    return d;
  }

  function octopus() {
    let d = 'M2.3 0A2.3 2.3 0 1 1-2.3 0A2.3 2.3 0 1 1 2.3 0';
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + 0.3;
      d += `M${polar(2.3, a)}C${polar(5, a - 0.5)} ${polar(8, a - 0.1)} ${polar(8.6, a + 0.35)}C${polar(8.8, a + 0.62)} ${polar(6.4, a + 0.72)} ${polar(6.3, a + 0.42)}`;
    }
    return d;
  }

  function ammonite() {
    const turns = 2.4;
    const radius = (t) => 0.8 + 7.4 * (t ** 1.35);
    const at = (t) => t * turns * 2 * Math.PI - 0.5;
    let d = '';
    for (let i = 0; i <= 90; i++) d += `${i ? 'L' : 'M'}${polar(radius(i / 90), at(i / 90))}`;
    for (let i = 0; i < 13; i++) { // 殼上的肋紋
      const t = 0.61 + i * 0.03;
      const inner = radius(Math.max(0, t - 1 / turns));
      d += `M${polar(inner + 0.7, at(t) - 0.12)}L${polar(radius(t) - 0.5, at(t))}`;
    }
    return d;
  }

  const placed = (d, k) => { const [x, y] = corner(k); return `<path d="${d}" transform="translate(${f(x)} ${f(y)})"/>`; };
  const motifs = [0, 2, 4].map((k) => placed(starfish(), k)).join('')
    + [1, 3, 5].map((k) => placed(octopus(), k)).join('')
    + `<path d="${ammonite()}"/>`;
  // 亮線往右下偏一點，看起來像壓進水泥的凹槽
  const relief = `<g clip-path="url(#hex-clip)" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <g stroke="#b9d3cb" stroke-width="1" transform="translate(.55 .55)">${motifs}</g>
    <g stroke="#2f6863" stroke-width="1">${motifs}</g></g>`;

  function svg(markup) {
    const t = document.createElement('template');
    t.innerHTML = markup;
    return t.content.firstElementChild;
  }

  function install() {
    document.body.append(svg(`<svg width="0" height="0" class="defs" aria-hidden="true"><defs>
      <clipPath id="hex-clip"><path d="${hexagon(R - 0.35)}"/></clipPath>
      <g id="hex-relief">${relief}</g></defs></svg>`));
  }

  // 三排蜂巢：相鄰兩排剛好差一塊，任何數量都排得出來
  function threeRows(n) {
    if (n < 6) return [n];
    const m = Math.round(n / 3);
    return { 0: [m - 1, m, m + 1], 1: [m, m + 1, m], '-1': [m, m - 1, m] }[n - 3 * m];
  }

  const TONES = ['#7fa9a0', '#86aea4', '#78a299'];

  function floor({ rows, laid, label, cls = '', current = false }) {
    const widest = Math.max(...rows);
    const total = rows.reduce((a, b) => a + b, 0);
    let i = 0;
    let tiles = '';
    rows.forEach((count, r) => {
      for (let c = 0; c < count; c++, i++) {
        const x = (widest - count) * W / 2 + c * W + W / 2;
        const y = r * ROW + R;
        const state = i < laid ? `laid${current && i === laid - 1 ? ' just-laid' : ''}` : i === laid && current ? 'now' : 'bare';
        tiles += `<g transform="translate(${f(x)} ${f(y)})"><g class="${state}"><path d="${hexagon(R - 0.35)}"${i < laid ? ` fill="${TONES[(i * 2 + r) % 3]}"` : ''}/>${i < laid ? '<use href="#hex-relief"/>' : ''}</g></g>`;
      }
    });
    const el = svg(`<svg viewBox="-1 -1 ${f(widest * W + 2)} ${f((rows.length - 1) * ROW + 2 * R + 2)}" role="img">${tiles}</svg>`);
    el.setAttribute('class', `floor ${cls}`);
    el.setAttribute('aria-label', label || `進度：${laid} / ${total}`);
    return el;
  }

  // 作業進行中的細長進度條，太小了所以不畫圖案
  function strip(count, laid) {
    let tiles = '';
    for (let i = 0; i < count; i++) {
      tiles += `<path class="${i < laid ? 'laid' : i === laid ? 'now' : 'bare'}" transform="translate(${f(i * W + W / 2)} ${R})" d="${hexagon(R - 1.5)}"/>`;
    }
    const el = svg(`<svg viewBox="-1 -1 ${f(count * W + 2)} ${2 * R + 2}" role="img">${tiles}</svg>`);
    el.setAttribute('class', 'strip');
    el.setAttribute('aria-label', `進度：${laid} / ${count}`);
    return el;
  }

  root.Tiles = { install, floor, strip, threeRows };
})(window);
