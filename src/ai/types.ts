import type { Analysis } from '../types';

export type StepStatus = 'pending' | 'active' | 'done' | 'skipped' | 'failed';

export interface AnalysisStep {
  id: 'model' | 'face' | 'segment' | 'rig' | 'styles';
  label: string;
  status: StepStatus;
  detail?: string;
}

export type StepReporter = (id: AnalysisStep['id'], status: StepStatus, detail?: string) => void;

/**
 * Exchangeable vision provider. Implementations must be honest about what they did:
 * `source` in the returned Analysis says which engine produced the result.
 */
export interface VisionProvider {
  readonly id: 'mediapipe' | 'remote' | 'heuristic';
  readonly label: string;
  analyze(image: HTMLCanvasElement, report: StepReporter): Promise<Analysis>;
}
