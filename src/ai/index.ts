import type { Analysis, AppPrefs } from '../types';
import { HeuristicProvider } from './heuristic';
import { MediaPipeProvider } from './mediapipe';
import { REMOTE_ENDPOINT, RemoteProvider } from './remote';
import type { StepReporter } from './types';

export { REMOTE_ENDPOINT };
export type { AnalysisStep, StepReporter, StepStatus } from './types';

/** Runs the configured provider chain with graceful, clearly-labelled fallbacks. */
export async function analyzeImage(image: HTMLCanvasElement, prefs: AppPrefs, report: StepReporter): Promise<Analysis> {
  const notes: string[] = [];
  if (prefs.aiMode === 'remote' && REMOTE_ENDPOINT && prefs.remoteConsent) {
    try {
      return await new RemoteProvider().analyze(image, report);
    } catch (e) {
      notes.push(`Cloud AI failed (${(e as Error).message}). Fell back to on-device processing.`);
      report('model', 'failed', 'Cloud AI unavailable — falling back');
    }
  }
  if (prefs.aiMode !== 'basic') {
    try {
      const a = await new MediaPipeProvider().analyze(image, report);
      if (a.faceFound) return { ...a, notes: [...notes, ...a.notes] };
      // AI ran but found no face: estimate with the heuristic and keep the AI person mask.
      report('face', 'active', 'No face found by AI — estimating focus area…');
      const h = await new HeuristicProvider().analyze(image, () => {});
      report('face', 'done', h.faces.length ? 'No face detected by AI · estimated focus area' : 'No face detected · centred focus area');
      if (a.mask) report('segment', 'done', 'Person mask created');
      return { ...h, mask: a.mask, maskSource: a.maskSource, notes: [...notes, 'The AI face detector found no face.', ...h.notes] };
    } catch (e) {
      console.warn('On-device AI failed', e);
      notes.push('On-device AI could not run on this device/browser, so a basic estimate was used.');
      report('model', 'failed', 'On-device AI unavailable — using basic mode');
    }
  }
  const h = await new HeuristicProvider().analyze(image, report);
  return { ...h, notes: [...notes, ...h.notes] };
}
