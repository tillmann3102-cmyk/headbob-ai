import type { Analysis, NormBox, PersonMask } from '../types';
import { headFromFace } from './head';
import type { StepReporter, VisionProvider } from './types';

/**
 * Optional server-side provider. Only active when VITE_AI_ENDPOINT points at YOUR backend
 * (see server/ai-proxy.mjs) AND the user explicitly consented in Settings. API keys stay on
 * that server — this client never sees them.
 *
 * Contract: POST {endpoint}/analyze, multipart field "image" (JPEG)
 * -> 200 { faces: [{x,y,w,h,score}] (normalised 0..1), mask?: { width, height, data: base64 of uint8 } }
 */
export const REMOTE_ENDPOINT: string | undefined = (import.meta.env.VITE_AI_ENDPOINT as string | undefined)?.replace(/\/$/, '') || undefined;

export class RemoteProvider implements VisionProvider {
  readonly id = 'remote' as const;
  readonly label = 'Cloud AI (your server)';

  async analyze(image: HTMLCanvasElement, report: StepReporter): Promise<Analysis> {
    if (!REMOTE_ENDPOINT) throw new Error('No AI endpoint configured');
    report('model', 'active', 'Uploading image to your AI server (consent given)…');
    const blob = await new Promise<Blob>((r, j) => image.toBlob((b) => (b ? r(b) : j(new Error('encode failed'))), 'image/jpeg', 0.9));
    const fd = new FormData();
    fd.append('image', blob, 'image.jpg');
    const res = await fetch(`${REMOTE_ENDPOINT}/analyze`, { method: 'POST', body: fd });
    if (!res.ok) throw new Error(`AI server answered ${res.status}: ${(await res.text()).slice(0, 160)}`);
    const json = (await res.json()) as { faces?: (NormBox & { score?: number })[]; mask?: { width: number; height: number; data: string } };
    report('model', 'done', 'Server responded');
    const faces = (json.faces ?? []).filter((f) => f.w > 0 && f.h > 0);
    let mask: PersonMask | undefined;
    if (json.mask?.data) {
      const bin = atob(json.mask.data);
      const data = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
      if (data.length === json.mask.width * json.mask.height) mask = { width: json.mask.width, height: json.mask.height, data };
    }
    report('face', faces.length ? 'done' : 'skipped', faces.length ? 'Face detected by server' : 'Server found no face');
    report('segment', mask ? 'done' : 'skipped', mask ? 'Server returned a person mask' : 'No mask returned');
    const aspect = image.width / image.height;
    return {
      source: 'remote', faceFound: faces.length > 0, faceScore: faces[0]?.score, faces,
      head: faces.length ? headFromFace(faces[0], aspect) : { cx: 0.5, cy: 0.36, rx: 0.2, ry: 0.2 },
      mask, maskSource: mask ? 'remote' : undefined, notes: ['Analysed by your configured AI server.'],
    };
  }
}
