export type SfxType =
  | 'shoot_rifle'
  | 'shoot_shotgun'
  | 'shoot_minigun'
  | 'shoot_laser'
  | 'shoot_rocket'
  | 'gate_tick'
  | 'gate_flip'
  | 'explosion'
  | 'hit'
  | 'dash'
  | 'ultimate'
  | 'boss_warn'
  | 'ui_click'
  | 'pickup';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private masterVolume = 0.7;
  private sfxVolume = 0.8;
  private musicVolume = 0.35;
  private muted = false;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.muted) {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
    this.applyVolumes();
  }

  setVolumes(master: number, sfx: number, music: number): void {
    this.masterVolume = Math.max(0, Math.min(1, master));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.applyVolumes();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
      void this.ctx.resume();
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, now, 0.02);
  }

  startMusic(): void {
    if (this.musicTimer !== null) return;
    const bassNotes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.muted) return;
      const freq = bassNotes[this.musicStep % bassNotes.length] ?? 55;
      this.musicStep++;
      this.playTone(freq, 0.16, 'sawtooth', 0.14, this.musicGain, 180);
    }, 220);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  play(type: SfxType): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running' || this.muted) return;
    switch (type) {
      case 'shoot_rifle':
        this.playTone(520, 0.045, 'square', 0.08, this.sfxGain, 220);
        break;
      case 'shoot_shotgun':
        this.playNoise(0.09, 0.16, 900);
        break;
      case 'shoot_minigun':
        this.playTone(680, 0.03, 'sawtooth', 0.06, this.sfxGain, 300);
        break;
      case 'shoot_laser':
        this.playTone(980, 0.08, 'sine', 0.1, this.sfxGain, 340);
        break;
      case 'shoot_rocket':
        this.playNoise(0.14, 0.14, 450);
        break;
      case 'gate_tick':
        this.playTone(640, 0.04, 'triangle', 0.09, this.sfxGain);
        break;
      case 'gate_flip':
        this.playTone(523.25, 0.08, 'triangle', 0.15, this.sfxGain, 880);
        break;
      case 'explosion':
        this.playNoise(0.28, 0.25, 320);
        this.playTone(90, 0.25, 'sine', 0.25, this.sfxGain, 32);
        break;
      case 'hit':
        this.playTone(180, 0.04, 'triangle', 0.07, this.sfxGain, 90);
        break;
      case 'dash':
        this.playTone(320, 0.12, 'sine', 0.14, this.sfxGain, 760);
        break;
      case 'ultimate':
        this.playTone(220, 0.35, 'sawtooth', 0.2, this.sfxGain, 880);
        break;
      case 'boss_warn':
        this.playTone(440, 0.22, 'sawtooth', 0.18, this.sfxGain, 220);
        break;
      case 'ui_click':
        this.playTone(720, 0.03, 'sine', 0.08, this.sfxGain);
        break;
      case 'pickup':
        this.playTone(587.33, 0.09, 'sine', 0.12, this.sfxGain, 880);
        break;
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    dest: AudioNode,
    endFreq?: number,
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playNoise(duration: number, volume: number, cutoffHz: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const sampleCount = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoffHz;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }
}
