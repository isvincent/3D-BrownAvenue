// 語音導覽：使用瀏覽器內建語音合成，優先選用台灣華語（zh-TW）語音。
const synth = window.speechSynthesis;
const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };
const isTW = v => /^(zh|cmn)[-_](Hant[-_])?TW/i.test(v.lang), isZh = v => /^(zh|cmn)/i.test(v.lang);
// 自然語音優先：Edge 線上語音 > Google 國語 > 系統語音
const rank = v => (isTW(v) ? 100 : 0) + (/natural|neural|online/i.test(v.name) ? 30 : 0) + (/hsiao\s?chen|曉臻|hsiaoyu|曉雨/i.test(v.name) ? 12 : 0) + (/google|國語|臺灣|台灣/i.test(v.name) ? 10 : 0) + (/mei-?jia|美佳/i.test(v.name) ? 8 : 0) + (/yating|雅婷|hanhan|涵涵|zhiwei|志威/i.test(v.name) ? 5 : 0) + (/premium|enhanced/i.test(v.name) ? 6 : 0);

export const Voice = {
  voices: [], voice: null, rate: +store.get('rate', 1), enabled: store.get('voice', '1') === '1', token: 0, onchange: null, broken: false,
  load() { if (!synth) return; const l = synth.getVoices().filter(isZh).sort((a, b) => rank(b) - rank(a)); if (!l.length) return; this.voices = l; const s = store.get('voiceName'); this.voice = l.find(v => v.name === s) || l.find(isTW) || null; this.onchange?.(); },
  get status() { if (!synth) return '此瀏覽器不支援語音合成，將以字幕導覽。'; if (this.voice) return isTW(this.voice) ? `台灣華語語音：${this.voice.name}` : `目前語音不是台灣口音：${this.voice.name}`; return this.voices.length ? '這台裝置沒有台灣華語語音，將以字幕導覽。可在語音設定中改選其他華語語音。' : '尚未偵測到華語語音，將以字幕導覽。'; },
  get short() { return this.voice ? this.voice.name.replace(/Microsoft|Online \(Natural\)|- Chinese.*$/g, '').trim() : '字幕模式'; },
  pick(name) { this.voice = this.voices.find(v => v.name === name) || null; store.set('voiceName', name); this.onchange?.(); },
  setRate(r) { this.rate = r; store.set('rate', r); }, setEnabled(b) { this.enabled = b; store.set('voice', b ? '1' : '0'); if (!b) synth?.cancel(); this.onchange?.(); },
  stop() { this.token++; synth?.cancel(); },
  // 朗讀一句；無語音時依字數計時，讓字幕導覽節奏一致。回傳 true=完成、false=被中斷
  say(text) {
    const id = ++this.token; synth?.cancel(); const est = 900 + text.length * 215 / this.rate;
    return new Promise(done => {
      let ended = false; const end = ok => { if (ended) return; ended = true; clearInterval(iv); clearTimeout(tm); done(ok && id === this.token); }; const iv = setInterval(() => { if (id !== this.token) end(false); }, 120); let tm;
      if (!synth || !this.voice || !this.enabled || this.broken) { tm = setTimeout(() => end(true), est); return; }
      const u = new SpeechSynthesisUtterance(text); u.voice = this.voice; u.lang = this.voice.lang; u.rate = this.rate; u.pitch = 1.03; let started = false; u.onstart = () => { started = true; }; u.onend = () => end(true);
      const t0 = performance.now(); u.onerror = e => { if (id !== this.token || e.error === 'interrupted' || e.error === 'canceled') return; if (e.error !== 'not-allowed') this.broken = true; tm = setTimeout(() => end(true), Math.max(0, est - (performance.now() - t0))); };
      setTimeout(() => { if (id === this.token) synth.speak(u); }, 60); // Chrome 在 cancel 後立即 speak 可能被忽略
      setTimeout(() => { if (!started && !ended && id === this.token) { this.broken = true; tm = setTimeout(() => end(true), Math.max(0, est - 5000)); } }, 5000); tm = setTimeout(() => end(true), est * 2.4 + 6000);
    });
  }
};
if (synth) { Voice.load(); synth.addEventListener?.('voiceschanged', () => Voice.load()); setTimeout(() => Voice.load(), 800); setTimeout(() => Voice.load(), 2500); }
