let ctx: AudioContext | null = null;

/** Shared AudioContext. Must first be created/resumed inside a user gesture on iOS. */
export function audioContext(): AudioContext {
  if (!ctx || ctx.state === 'closed') {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  return ctx;
}

export function unlockAudio() {
  const c = audioContext();
  if (c.state === 'suspended') void c.resume();
  return c;
}

export const MAX_AUDIO_BYTES = 40 * 1024 * 1024;
export const AUDIO_ACCEPT = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.webm';

export async function decodeAudio(blob: Blob): Promise<AudioBuffer> {
  if (blob.size > MAX_AUDIO_BYTES) throw new Error('Audio file is larger than 40 MB.');
  const data = await blob.arrayBuffer();
  const c = audioContext();
  return await new Promise<AudioBuffer>((resolve, reject) => {
    // callback form for older Safari
    const p = c.decodeAudioData(data, resolve, () => reject(new Error('This audio format can’t be decoded by your browser. Try MP3, M4A or WAV.')));
    if (p && typeof p.then === 'function') p.then(resolve, () => {});
  });
}

/** Generates a short click used by the demo rhythm preview. */
export function playClick(c: AudioContext, when: number, accent: boolean, out: AudioNode) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.value = accent ? 1500 : 1000;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(accent ? 0.35 : 0.2, when + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
  o.connect(g).connect(out);
  o.start(when);
  o.stop(when + 0.08);
}
