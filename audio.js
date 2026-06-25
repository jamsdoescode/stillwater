export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.drone = null;
    this.droneGain = null;
    this.filter = null;
    this.ready = false;
    this.breathLevel = 0;
  }

  async init() {
    if (this.ready) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.ctx.destination);

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 400;
    this.filter.Q.value = 2;
    this.filter.connect(this.master);

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0.15;
    this.droneGain.connect(this.filter);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 55;
    osc1.connect(this.droneGain);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.5;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.08;
    osc2.connect(g2);
    g2.connect(this.filter);

    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = 110;
    const g3 = this.ctx.createGain();
    g3.gain.value = 0.04;
    osc3.connect(g3);
    g3.connect(this.filter);

    osc1.start();
    osc2.start();
    osc3.start();

    this.drone = { osc1, osc2, osc3, g2, g3 };
    this.ready = true;
  }

  async wake() {
    await this.init();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(0, now);
    this.master.gain.linearRampToValueAtTime(0.7, now + 3);
  }

  setBreath(level) {
    this.breathLevel = level;
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    const freq = 400 + level * 1200;
    this.filter.frequency.setTargetAtTime(freq, now, 0.08);
    this.droneGain.gain.setTargetAtTime(0.12 + level * 0.2, now, 0.08);
    this.drone.osc1.frequency.setTargetAtTime(55 + level * 30, now, 0.1);
  }

  ripple(x, y, intensity = 1) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const pan = this.ctx.createStereoPanner();

    const freq = 200 + (y / window.innerHeight) * 600 + Math.random() * 80;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, now + 1.2);

    pan.pan.value = (x / window.innerWidth) * 2 - 1;
    gain.gain.setValueAtTime(0.12 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);

    osc.connect(gain);
    gain.connect(pan);
    pan.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.5);
  }

  setPalette(mode) {
    if (!this.ready) return;
    const freqs = {
      ocean: [55, 82.5, 110],
      ember: [73, 110, 146],
      void: [41, 62, 82],
    }[mode] || [55, 82.5, 110];
    const now = this.ctx.currentTime;
    this.drone.osc1.frequency.setTargetAtTime(freqs[0], now, 0.5);
    this.drone.osc2.frequency.setTargetAtTime(freqs[1], now, 0.5);
    this.drone.osc3.frequency.setTargetAtTime(freqs[2], now, 0.5);
  }
}
