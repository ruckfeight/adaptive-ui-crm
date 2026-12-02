export type UIMode = 'static' | 'adaptive';
export type ActiveTab = 'workspace' | 'research';

export interface SusResult {
  id: string;
  mode: UIMode;
  score: number;
  completedAt: string;
}

export type {
  EngineConfig,
  ElementStats,
  MutationPatch,
  RelevanceBreakdown,
  EngineSnapshot,
} from './adaptive-engine';

export type {
  ExperimentMode,
  ClickPoint,
  FittsSample,
  TaskRunResult,
  ExportSusItem,
} from './fitts-metrics';

export type { CrmModule, ExperimentTask } from '../data/crm-modules';