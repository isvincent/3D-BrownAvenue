// Tone.js 即時合成的環境音、配樂與互動音效，不需任何音檔。
let T = null; const s = {}; let vol = 1, on = true;
export const Audio = {
  ready: false,
  async start() {
    if (this.ready || this.loading) return; this.loading = true;
    try {
      await new Promise((ok, no) => { if (window.Tone) return ok(); const e = document.createElement('script'); e.src = 'vendor/tone/Tone.js'; e.onload = ok; e.onerror = no; document.head.append(e); }); T = window.Tone; await T.start();
      s.master = new T.Gain(on ? .8 : 0).toDestination(); s.rev = new T.Reverb({ decay: 4.5, wet: 1 }).connect(s.master); s.amb = new T.Gain(1).connect(s.master); s.fx = new T.Gain(1).connect(s.master); s.fxr = new T.Gain(.25).connect(s.rev); s.fx.connect(s.fxr);
      s.wg = new T.Gain(.05).connect(s.amb); s.wf = new T.Filter(500, 'bandpass').connect(s.wg); s.wf.Q.value = .6; s.wind = new T.Noise('pink').connect(s.wf).start(); s.lfo = new T.LFO(.09, 260, 900).connect(s.wf.frequency).start();
      s.rg = new T.Gain(0).connect(s.amb); s.rf = new T.Filter(3800, 'bandpass').connect(s.rg); s.rf.Q.value = .4; s.rust = new T.Noise('white').connect(s.rf).start(); // 稻葉摩擦
      s.wag = new T.Gain(0).connect(s.amb); s.waf = new T.Filter(1300, 'bandpass').connect(s.wag); s.water = new T.Noise('brown').connect(s.waf).start(); s.wl = new T.LFO(1.7, 800, 2100).connect(s.waf.frequency).start();
      s.trg = new T.Gain(0).connect(s.amb); s.trf = new T.Filter(260, 'lowpass').connect(s.trg); s.train = new T.Noise('brown').connect(s.trf).start(); s.raing = new T.Gain(0).connect(s.amb); s.rain = new T.Noise('white').connect(new T.Filter(5200, 'lowpass').connect(s.raing)).start();
      s.bird = new T.FMSynth({ harmonicity: 1.4, modulationIndex: 2, envelope: { attack: .01, decay: .08, sustain: .1, release: .08 }, volume: -25 }).connect(s.fx); s.bug = new T.Synth({ oscillator: { type: 'sawtooth' }, envelope: { attack: .01, decay: .03, sustain: 0, release: .02 }, volume: -36 }).connect(s.fx);
      s.mus = new T.Gain(.55).connect(s.master); s.mrev = new T.Gain(.5).connect(s.rev); s.mus.connect(s.mrev); s.gtr = new T.PluckSynth({ attackNoise: .7, dampening: 3200, resonance: .965, volume: -13 }).connect(s.mus); s.gtr2 = new T.PluckSynth({ attackNoise: .5, dampening: 2200, resonance: .975, volume: -12 }).connect(s.mus); s.pad = new T.PolySynth(T.Synth, { oscillator: { type: 'sine' }, envelope: { attack: 2.4, decay: 1, sustain: .5, release: 4 }, volume: -29 }).connect(s.mus);
      s.bell = new T.MetalSynth({ envelope: { attack: .001, decay: .7, release: .2 }, harmonicity: 8.1, modulationIndex: 12, resonance: 5200, octaves: .5, volume: -24 }).connect(s.fx); s.tok = new T.MembraneSynth({ pitchDecay: .01, octaves: 2, envelope: { attack: .001, decay: .14, sustain: 0 }, volume: -12 }).connect(s.fx); s.horn = new T.PolySynth(T.Synth, { oscillator: { type: 'fatsawtooth', count: 3, spread: 14 }, envelope: { attack: .06, decay: .1, sustain: .8, release: .5 }, volume: -24 }).connect(s.fx); s.nf = new T.Filter(1500, 'bandpass').connect(s.fx); s.nz = new T.NoiseSynth({ envelope: { attack: .02, decay: .5, sustain: 0 }, volume: -16 }).connect(s.nf); s.mel = new T.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: .01, decay: .2, sustain: .05, release: .2 }, volume: -18 }).connect(s.fx);
      // 五聲音階緩板撥弦
      const ch = [['D3', 'A3', 'D4', 'F#4', 'A4', 'B4'], ['B2', 'F#3', 'B3', 'D4', 'F#4', 'A4'], ['G2', 'D3', 'B3', 'D4', 'E4', 'A4'], ['A2', 'E3', 'A3', 'D4', 'E4', 'B4']]; let step = 0; T.getTransport().bpm.value = 76; new T.Loop(t => { const c = ch[Math.floor(step / 8) % 4], i = step % 8; if (i === 0) { s.gtr2.triggerAttack(c[0], t); s.pad.triggerAttackRelease([c[1], c[3]], '1m', t); } if ([1, 2, 4, 5, 7].includes(i) && Math.random() < .82) s.gtr.triggerAttack(c[1 + Math.floor(Math.random() * 5)], t + Math.random() * .015); step++; }, '8n').start(0); T.getTransport().start();
      this.ready = true;
    } catch (e) { console.warn('音訊無法啟動', e); } this.loading = false;
  },
  get on() { return on; }, toggle() { on = !on; if (this.ready) s.master.gain.rampTo(on ? .8 : 0, .3); return on; },
  duck(b) { if (!this.ready) return; s.mus.gain.rampTo(b ? .16 : .55, .8); s.amb.gain.rampTo(b ? .5 : 1, .8); },
  // 依場景狀態更新環境音
  update({ wind, water, train, night, rain, field, high }) {
    if (!this.ready) return; s.wg.gain.rampTo(.03 + wind * .07 + high * .05, .5); s.rg.gain.rampTo(field * wind * .012, .5); s.wag.gain.rampTo(water * .32, .5); s.trg.gain.rampTo(train * .6, .3); s.raing.gain.rampTo(rain ? .05 : 0, 1);
    try { if (night < .4 && Math.random() < .1 && !rain) { const n = T.now() + .05, f = 2300 + Math.random() * 1500, k = 2 + Math.random() * 4 | 0; for (let i = 0; i < k; i++) s.bird.triggerAttackRelease(f * (1 + (i % 2) * .14), .06, n + i * .12, .4 + Math.random() * .5); } if (night > .5 && Math.random() < .55) { const n = T.now() + .05; for (let i = 0; i < 7; i++) s.bug.triggerAttackRelease(3900 + Math.random() * 60, .02, n + i * .055, .5); } } catch { }
  },
  play(k) {
    if (!this.ready) return; const n = T.now() + .02; try {
      if (k === 'horn') s.horn.triggerAttackRelease(['E4', 'G#4', 'B4'], .9, n); else if (k === 'beep') { s.horn.triggerAttackRelease(['A4'], .14, n); s.horn.triggerAttackRelease(['A4'], .2, n + .24); } else if (k === 'bell') { s.bell.triggerAttackRelease(900, .3, n, .8); s.bell.triggerAttackRelease(900, .3, n + .16, .6); } else if (k === 'wood') s.tok.triggerAttackRelease('A3', .1, n); else if (k === 'click') s.tok.triggerAttackRelease('E4', .05, n); else if (k === 'stone' || k === 'engine') { s.nf.frequency.value = 240; s.nz.triggerAttackRelease(1.2, n); } else if (k === 'splash') { s.nf.frequency.value = 1700; s.nz.triggerAttackRelease(.6, n); } else if (k === 'tea') { s.nf.frequency.value = 2600; s.nz.triggerAttackRelease(1.4, n); for (let i = 0; i < 9; i++) s.mel.triggerAttackRelease(500 + i * 55 + Math.random() * 60, .05, n + i * .17, .25); } else if (k === 'laugh') [784, 988, 880, 1175].forEach((f, i) => s.mel.triggerAttackRelease(f, .1, n + i * .11, .5)); else if (k === 'shutter') { s.tok.triggerAttackRelease('C5', .03, n); s.tok.triggerAttackRelease('G4', .03, n + .09); } else if (k === 'warn') { s.mel.triggerAttackRelease(660, .12, n); s.mel.triggerAttackRelease(520, .16, n + .16); } else if (k === 'stop') { s.mel.triggerAttackRelease(587, .14, n); s.mel.triggerAttackRelease(880, .3, n + .14); }
    } catch { }
  }
};
