// 用裝置內建的語音朗讀，優先選西班牙本土、比較自然的聲音。
(function (root) {
  'use strict';
  const CHOICE = 'letsespanol:voice'; // 每台裝置的聲音不同，只存在這台裝置
  const tag = (v) => v.lang.replace('_', '-').toLowerCase();
  const idOf = (v) => `${v.voiceURI}|${v.name}`;

  // iPhone 和 Mac 清單裡的機械聲，名稱通常排在 Mónica 前面
  const isRobotic = (v) => /eloquence/i.test(v.voiceURI)
    || /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i.test(v.name);

  function quality(v) {
    if (isRobotic(v)) return 0;
    const label = `${v.voiceURI} ${v.name}`;
    if (/premium|natural|高級|高品質/i.test(label)) return 3;
    if (/enhanced|google|mejorada|增強|加強/i.test(label)) return 2;
    return 1;
  }

  // 只留西班牙文的聲音，最適合的排最前面：先看是不是西班牙本土，再看音質
  function rankVoices(voices) {
    const score = (v) => (tag(v) === 'es-es' ? 10 : 0) + quality(v);
    return voices.filter((v) => /^es(-|$)/.test(tag(v))).sort((a, b) => score(b) - score(a));
  }

  const pickVoice = (voices, choice) => {
    const ranked = rankVoices(voices);
    return ranked.find((v) => idOf(v) === choice) || ranked[0];
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = { rankVoices, pickVoice, idOf, isRobotic }; return; }

  const synth = root.speechSynthesis;
  if (synth) synth.getVoices(); // 部分瀏覽器要先呼叫一次才會載入清單

  root.Voices = {
    list: () => (synth ? rankVoices(synth.getVoices()) : []),
    // auto：不管使用者的選擇，看自動會挑到哪一個
    current: (auto) => (synth ? pickVoice(synth.getVoices(), auto ? null : localStorage.getItem(CHOICE)) : undefined),
    choice: () => localStorage.getItem(CHOICE),
    choose(id) { if (id) localStorage.setItem(CHOICE, id); else localStorage.removeItem(CHOICE); },
    onChange(run) { if (synth) synth.onvoiceschanged = run; }, // 清單有時會晚一點才載入
    idOf,
    isRobotic,
  };

  // 沒有西班牙語音，或 3 秒內沒開始播放，就呼叫 onFail
  root.speak = function (text, onFail, rate = 0.9) {
    const chosen = root.Voices.current();
    if (!synth || (!chosen && synth.getVoices().length)) { onFail(); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = chosen ? chosen.lang : 'es-ES';
    if (chosen) u.voice = chosen;
    u.rate = rate;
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
})(typeof window !== 'undefined' ? window : globalThis);
