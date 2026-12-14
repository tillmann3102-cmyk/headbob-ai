/**
 * Beat clock + a small, real onset/tempo detector that runs locally on a decoded AudioBuffer.
 * Algorithm: low-band energy onset envelope -> autocorrelation tempo estimate (70-180 BPM)
 * -> phase alignment of a beat grid -> per-beat snap to the strongest nearby onset.
 */

export interface BeatState {
  phase: number; // continuous beat count (beat n happens at phase === n)
  index: number; // integer beat index
  frac: number; // 0..1 position inside the current beat
  since: number; // seconds since last beat
  period: number; // seconds per beat
}

export class BeatClock {
  private beats: number[] | null;
  readonly bpm: number;
  private period: number;

  /** beats: beat times in clip time (s). If null, a steady demo rhythm at `bpm` is used. */
  constructor(bpm: number, beats: number[] | null = null) {
    this.bpm = bpm;
    this.period = 60 / bpm;
    this.beats = beats && beats.length > 1 ? beats : null;
  }

  get isSynced() {
    return this.beats !== null;
  }

  at(t: number): BeatState {
    const b = this.beats;
    if (!b) {
      const phase = t / this.period;
      const index = Math.floor(phase);
      const frac = phase - index;
      return { phase, index, frac, since: frac * this.period, period: this.period };
    }
    if (t < b[0]) {
      const phase = (t - b[0]) / this.period;
      const index = Math.floor(phase);
      const frac = phase - index;
      return { phase, index, frac, since: frac * this.period, period: this.period };
    }
    // binary search for last beat <= t
    let lo = 0, hi = b.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (b[mid] <= t) lo = mid; else hi = mid - 1;
    }
    const cur = b[lo];
    const next = lo + 1 < b.length ? b[lo + 1] : cur + this.period;
    const period = Math.max(0.2, next - cur);
    const frac = Math.min(1, (t - cur) / period);
    return { phase: lo + frac, index: lo, frac, since: t - cur, period };
  }
}

export interface BeatAnalysis {
  bpm: number;
  beats: number[];
  confidence: number; // 0..1
}

const yieldToUi = () => new Promise((r) => setTimeout(r, 0));

export async function detectBeats(buffer: AudioBuffer): Promise<BeatAnalysis> {
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const chs = Math.min(2, buffer.numberOfChannels);
  const data: Float32Array[] = [];
  for (let c = 0; c < chs; c++) data.push(buffer.getChannelData(c));

  // 1) Onset envelope from low-passed energy (kick/bass) + broadband energy.
  const hop = Math.round(sr * 0.01); // 10 ms
  const frames = Math.floor(len / hop);
  const low = new Float32Array(frames);
  const full = new Float32Array(frames);
  const a = Math.exp((-2 * Math.PI * 160) / sr); // one-pole lowpass ~160 Hz
  let lp = 0;
  for (let f = 0; f < frames; f++) {
    let eL = 0, eF = 0;
    const start = f * hop;
    for (let i = start; i < start + hop; i++) {
      let x = 0;
      for (let c = 0; c < chs; c++) x += data[c][i];
      x /= chs;
      lp = a * lp + (1 - a) * x;
      eL += lp * lp;
      eF += x * x;
    }
    low[f] = Math.log1p(eL * 1000);
    full[f] = Math.log1p(eF * 100);
    if (f % 20000 === 0) await yieldToUi();
  }
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) {
    onset[f] = Math.max(0, low[f] - low[f - 1]) * 1.6 + Math.max(0, full[f] - full[f - 1]);
  }
  // remove local mean (adaptive threshold)
  const win = 25;
  const env = new Float32Array(frames);
  let acc = 0;
  for (let f = 0; f < frames; f++) {
    acc += onset[f];
    if (f >= win * 2) acc -= onset[f - win * 2];
    const mean = acc / Math.min(f + 1, win * 2);
    const c = f - win;
    if (c >= 0) env[c] = Math.max(0, onset[c] - mean);
  }

  // 2) Tempo via autocorrelation over 70..180 BPM (frames of 10 ms).
  const fps = sr / hop;
  const minLag = Math.round((60 / 180) * fps);
  const maxLag = Math.round((60 / 70) * fps);
  const N = Math.min(frames, Math.round(fps * 90)); // analyse up to 90 s
  let bestLag = Math.round((60 / 120) * fps);
  let bestScore = -Infinity;
  const scores: number[] = [];
  let energy = 0;
  for (let i = 0; i < N; i++) energy += env[i] * env[i];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < N; i++) sum += env[i] * env[i + lag];
    const bpm = (60 * fps) / lag;
    // mild prior towards 95-145 BPM where most edit music sits
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.6, 2));
    const score = sum * (0.75 + 0.25 * prior);
    scores.push(score);
    if (score > bestScore) { bestScore = score; bestLag = lag; }
  }
  await yieldToUi();
  // parabolic refinement of lag
  const bi = bestLag - minLag;
  let lagF = bestLag;
  if (bi > 0 && bi < scores.length - 1) {
    const y0 = scores[bi - 1], y1 = scores[bi], y2 = scores[bi + 1];
    const d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1);
    if (Math.abs(d) < 1) lagF = bestLag + d;
  }
  const period = lagF / fps;
  const bpm = 60 / period;
  const confidence = energy > 0 ? Math.min(1, bestScore / energy) : 0;

  // 3) Phase: choose offset that maximises onset energy on the grid.
  let bestPhase = 0, bestPhaseScore = -Infinity;
  const steps = Math.max(1, Math.round(lagF));
  for (let p = 0; p < steps; p++) {
    let sc = 0;
    for (let t = p; t < N; t += lagF) sc += env[Math.round(t)] || 0;
    if (sc > bestPhaseScore) { bestPhaseScore = sc; bestPhase = p; }
  }

  // 4) Walk the grid across the whole track, snapping each beat to the strongest onset within ±12%.
  const beats: number[] = [];
  const snap = Math.max(1, Math.round(lagF * 0.12));
  let t = bestPhase;
  while (t < frames) {
    const c = Math.round(t);
    let best = c, bestV = env[c] || 0;
    for (let k = c - snap; k <= c + snap; k++) {
      const v = env[k] || 0;
      if (k >= 0 && k < frames && v > bestV * 1.15) { bestV = v; best = k; }
    }
    beats.push(best / fps);
    t = best + lagF; // follow small tempo drifts
  }
  return { bpm: Math.round(bpm * 10) / 10, beats, confidence };
}
