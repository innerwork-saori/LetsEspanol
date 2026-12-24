// 用裝置內建的語音朗讀，優先選西班牙本土的聲音。
(function (root) {
  'use strict';
  const synth = root.speechSynthesis;
  const tag = (v) => v.lang.replace('_', '-').toLowerCase();

  function voice() {
    const all = synth.getVoices().filter((v) => tag(v).startsWith('es'));
    const spain = all.filter((v) => tag(v) === 'es-es');
    return spain.find((v) => /natural|google|premium|enhanced/i.test(v.name)) || spain[0] || all[0];
  }

  if (synth) synth.getVoices(); // 部分瀏覽器要先呼叫一次才會載入清單

  // 沒有西班牙語音，或 3 秒內沒開始播放，就呼叫 onFail
  root.speak = function (text, onFail) {
    const chosen = synth && voice();
    if (!synth || (!chosen && synth.getVoices().length)) { onFail(); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = chosen ? chosen.lang : 'es-ES';
    if (chosen) u.voice = chosen;
    u.rate = 0.9;
    let settled = false;
    const fail = () => { if (!settled) { settled = true; onFail(); } };
    u.onstart = () => { settled = true; };
    u.onerror = (e) => {
      // 連按播放鍵會中斷前一句，不算失敗
      if (e.error === 'interrupted' || e.error === 'canceled') settled = true;
      else fail();
    };
    setTimeout(fail, 3000);
    synth.speak(u);
  };
})(window);
