import { audioContext } from './audio';

export interface PlayerAudio {
  buffer: AudioBuffer;
  start: number; // offset into track
  muted: boolean;
}

/**
 * Playback clock for the live preview. When audio is attached and unmuted, the clock is driven by
 * AudioContext time so visuals stay locked to the music.
 */
export class Player {
  duration = 8;
  loop = true;
  playing = false;
  private t0 = 0; // clip time at last start/seek
  private perf0 = 0;
  private ctx0 = 0;
  private audio: PlayerAudio | null = null;
  private src: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private listeners = new Set<() => void>();

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    this.listeners.forEach((f) => f());
  }

  setAudio(a: PlayerAudio | null) {
    const t = this.time();
    const was = this.playing;
    this.stopSource();
    this.audio = a;
    this.t0 = t;
    if (was) this.startClock();
  }

  setDuration(d: number) {
    this.duration = Math.max(1, d);
    if (this.time() > this.duration) this.seek(0);
  }

  private usingAudio() {
    return !!this.audio && !this.audio.muted;
  }

  private stopSource() {
    if (this.src) {
      try {
        this.src.onended = null;
        this.src.stop();
      } catch {
        /* already stopped */
      }
      this.src.disconnect();
      this.src = null;
    }
  }

  private startClock() {
    this.perf0 = performance.now();
    if (this.usingAudio()) {
      const c = audioContext();
      if (c.state === 'suspended') void c.resume();
      const a = this.audio!;
      if (!this.gain) {
        this.gain = c.createGain();
        this.gain.connect(c.destination);
      }
      const src = c.createBufferSource();
      src.buffer = a.buffer;
      src.connect(this.gain);
      const offset = Math.min(a.buffer.duration - 0.01, a.start + this.t0);
      this.ctx0 = c.currentTime + 0.03;
      src.start(this.ctx0, Math.max(0, offset));
      this.src = src;
    }
  }

  time(): number {
    if (!this.playing) return this.t0;
    if (this.usingAudio() && this.src) {
      const c = audioContext();
      return this.t0 + Math.max(0, c.currentTime - this.ctx0);
    }
    return this.t0 + (performance.now() - this.perf0) / 1000;
  }

  /** Call once per animation frame: handles looping / stopping at the end. */
  tick(): number {
    let t = this.time();
    if (t >= this.duration) {
      if (this.loop && this.playing) {
        this.stopSource();
        this.t0 = t % this.duration;
        this.startClock();
        t = this.t0;
      } else {
        this.pause();
        this.t0 = this.duration;
        t = this.duration;
        this.emit();
      }
    }
    return t;
  }

  play() {
    if (this.playing) return;
    if (this.t0 >= this.duration - 0.01) this.t0 = 0;
    this.playing = true;
    this.startClock();
    this.emit();
  }

  pause() {
    if (!this.playing) return;
    this.t0 = Math.min(this.time(), this.duration);
    this.playing = false;
    this.stopSource();
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number) {
    const was = this.playing;
    this.stopSource();
    this.playing = false;
    this.t0 = Math.min(Math.max(0, t), this.duration);
    if (was) {
      this.playing = true;
      this.startClock();
    }
    this.emit();
  }

  restart() {
    this.seek(0);
    if (!this.playing) this.play();
  }

  setLoop(v: boolean) {
    this.loop = v;
    this.emit();
  }

  dispose() {
    this.stopSource();
    this.gain?.disconnect();
    this.listeners.clear();
  }
}
