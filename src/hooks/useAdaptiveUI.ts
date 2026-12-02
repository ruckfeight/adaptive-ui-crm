'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import {
  AdaptiveUIEngine,
  EngineConfig,
  MutationPatch,
  RelevanceBreakdown,
} from '../core/adaptive-engine';
import {
  calculateFittsSample,
  ClickPoint,
  ExperimentMode,
  FittsSample,
  TaskRunResult,
} from '../core/fitts-metrics';
import {
  CRM_MODULES,
  DEMO_PROFILES,
  EXPERIMENT_TASKS,
} from '../data/crm-modules';

const ELEMENT_IDS = CRM_MODULES.map((m) => m.id);
const STORAGE_RUNS_KEY = 'adaptive_ui_experiment_runs_v1';
const STORAGE_SUS_KEY = 'adaptive_ui_sus_results_v1';
const STORAGE_ENGINE_KEY = 'adaptive_ui_engine_state_v1';

export type UIMode = ExperimentMode;

export interface SusResult {
  id: string;
  mode: UIMode;
  score: number;
  completedAt: string;
}

export function useAdaptiveUI() {
  const [engine] = useState(() => new AdaptiveUIEngine(ELEMENT_IDS));
  const [engineConfig, setEngineConfig] = useState<EngineConfig>(() =>
    engine.getConfig()
  );
  const [mode, setModeState] = useState<UIMode>('adaptive');
  const [activeModuleId, setActiveModuleId] = useState<string>('dashboard');
  const [quickAccessIds, setQuickAccessIds] = useState<string[]>([]);
  const [relevance, setRelevance] = useState<RelevanceBreakdown[]>([]);
  const [lastPatch, setLastPatch] = useState<MutationPatch | null>(null);
  const [lastAlgorithmLatencyMs, setLastAlgorithmLatencyMs] = useState<number | null>(null);
  const [lastDomLatencyMs, setLastDomLatencyMs] = useState<number | null>(null);
  const [sensitivity, setSensitivity] = useState<number>(2);
  const [totalClicks, setTotalClicks] = useState<number>(0);
  const [totalMutations, setTotalMutations] = useState<number>(0);
  const [sessionHits, setSessionHits] = useState<number>(0);
  const [adaptiveClicks, setAdaptiveClicks] = useState<number>(0);
  const [passiveStats, setPassiveStats] = useState({
    hovers: 0,
    focuses: 0,
    lastSignal: 'Очікування подій DOM...',
  });

  // Стан експериментальних сценаріїв та метрик
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [completedRuns, setCompletedRuns] = useState<TaskRunResult[]>([]);
  const [susResults, setSusResults] = useState<SusResult[]>([]);
  const [fittsSamples, setFittsSamples] = useState<FittsSample[]>([]);
  const [lastRunFeedback, setLastRunFeedback] = useState<TaskRunResult | null>(null);

  const lastEnterPerfRef = useRef<number | null>(null);
  const lastClickPointRef = useRef<ClickPoint | null>(null);
  const taskModeRef = useRef<UIMode>('adaptive');
  const taskStartTimeRef = useRef<number>(0);
  const taskClicksRef = useRef<number>(0);
  const taskErrorsRef = useRef<number>(0);
  const taskFittsRef = useRef<FittsSample[]>([]);
  const taskHitsRef = useRef<number>(0);
  const taskMutationsRef = useRef<number>(0);

  const persistEngineState = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_ENGINE_KEY, JSON.stringify(engine.exportState()));
    } catch {
      // Ігноруємо помилки доступу до localStorage
    }
  }, [engine]);

  useEffect(() => {
    try {
      const savedRuns = localStorage.getItem(STORAGE_RUNS_KEY);
      if (savedRuns) setCompletedRuns(JSON.parse(savedRuns));

      const savedSus = localStorage.getItem(STORAGE_SUS_KEY);
      if (savedSus) setSusResults(JSON.parse(savedSus));

      const savedEngine = localStorage.getItem(STORAGE_ENGINE_KEY);
      if (savedEngine) {
        engine.importState(JSON.parse(savedEngine));
        setQuickAccessIds(engine.getQuickAccessItems());
        setRelevance(engine.computeRelevance());
        const current = engine.getCurrentElementId();
        if (current) setActiveModuleId(current);
      }
    } catch {
      // Ігноруємо пошкоджені дані
    }
  }, [engine]);

  // Безпечне перемикання режиму: блокується під час активного тесту, скидає рефи та розриває ланцюжок переходів
  const setMode = useCallback(
    (nextMode: UIMode) => {
      if (activeTaskId !== null) return;
      setModeState(nextMode);
      engine.breakTransitionSequence();
      persistEngineState();
      lastClickPointRef.current = null;
      lastEnterPerfRef.current = null;
    },
    [activeTaskId, engine, persistEngineState]
  );

  const startTask = useCallback(
    (taskId: string, resetEngine = false) => {
      const nowPerf = performance.now();
      if (resetEngine) {
        engine.reset();
        setQuickAccessIds([]);
        setRelevance([]);
        setLastPatch(null);
        setLastAlgorithmLatencyMs(null);
        setLastDomLatencyMs(null);
        localStorage.removeItem(STORAGE_ENGINE_KEY);
      }

      taskModeRef.current = mode;
      setActiveTaskId(taskId);
      setCurrentStepIndex(0);
      setLastRunFeedback(null);
      taskStartTimeRef.current = nowPerf;
      lastEnterPerfRef.current = nowPerf;
      lastClickPointRef.current = null;
      taskClicksRef.current = 0;
      taskErrorsRef.current = 0;
      taskFittsRef.current = [];
      taskHitsRef.current = 0;
      taskMutationsRef.current = 0;
    },
    [engine, mode]
  );

  const cancelTask = useCallback(() => {
    setActiveTaskId(null);
    setCurrentStepIndex(0);
    lastEnterPerfRef.current = null;
    lastClickPointRef.current = null;
  }, []);

  const selectModule = useCallback(
    (moduleId: string, event?: React.MouseEvent<HTMLElement>) => {
      const nowWall = Date.now();
      const nowPerf = performance.now();
      const effectiveMode = activeTaskId ? taskModeRef.current : mode;

      // 1. Монотонний замір часу, проведеного в ПОПЕРЕДНЬОМУ модулі
      const previousDwellTimeMs =
        lastEnterPerfRef.current !== null ? nowPerf - lastEnterPerfRef.current : 0;
      lastEnterPerfRef.current = nowPerf;

      // 2. Замір наближеної метрики Фіттса (інтервал між кліками в межах одного режиму)
      let fittsSample: FittsSample | null = null;
      if (event) {
        const currPoint: ClickPoint = {
          x: event.clientX,
          y: event.clientY,
          timestamp: nowPerf,
          mode: effectiveMode,
        };
        if (lastClickPointRef.current) {
          const rect = event.currentTarget.getBoundingClientRect();
          fittsSample = calculateFittsSample(
            lastClickPointRef.current,
            currPoint,
            rect,
            moduleId,
            effectiveMode
          );
          if (fittsSample) {
            setFittsSamples((prev) => [...prev.slice(-99), fittsSample!]);
            if (activeTaskId) {
              taskFittsRef.current.push(fittsSample);
            }
          }
        }
        lastClickPointRef.current = currPoint;
      }

      setActiveModuleId(moduleId);
      setTotalClicks((prev) => prev + 1);

      // 3. Ізоляція режимів: адаптивне ядро навчається ЛИШЕ в адаптивному режимі
      let wasInQuickAccess = false;
      if (effectiveMode === 'adaptive') {
        setAdaptiveClicks((prev) => prev + 1);
        wasInQuickAccess = engine.getQuickAccessItems().includes(moduleId);
        if (wasInQuickAccess) {
          setSessionHits((prev) => prev + 1);
        }

        const patch = engine.recordInteraction(moduleId, previousDwellTimeMs);
        setLastAlgorithmLatencyMs(engine.getLastExecutionLatencyMs());

        if (patch) {
          const uiStart = performance.now();
          setLastPatch(patch);
          setQuickAccessIds(patch.nextItems);
          setTotalMutations((prev) => prev + 1);
          if (activeTaskId) {
            taskMutationsRef.current += 1;
          }
          requestAnimationFrame(() => {
            setLastDomLatencyMs(Number((performance.now() - uiStart).toFixed(2)));
          });
        } else {
          setQuickAccessIds(engine.getQuickAccessItems());
        }

        setRelevance(engine.computeRelevance(nowWall));
        persistEngineState();
      }

      // 4. Прогрес активного експериментального сценарію
      if (activeTaskId) {
        const task = EXPERIMENT_TASKS.find((t) => t.id === activeTaskId);
        if (task) {
          taskClicksRef.current += 1;
          const expectedModuleId = task.steps[currentStepIndex];

          if (moduleId === expectedModuleId) {
            if (effectiveMode === 'adaptive' && wasInQuickAccess) {
              taskHitsRef.current += 1;
            }

            const isLastStep = currentStepIndex === task.steps.length - 1;
            if (isLastStep) {
              const durationMs = performance.now() - taskStartTimeRef.current;
              const samples = taskFittsRef.current;
              const avgMT =
                samples.length > 0
                  ? Number(
                      (
                        samples.reduce((acc, s) => acc + s.movementTimeMs, 0) /
                        samples.length
                      ).toFixed(0)
                    )
                  : null;
              const avgIP =
                samples.length > 0
                  ? Number(
                      (
                        samples.reduce((acc, s) => acc + s.throughputBps, 0) /
                        samples.length
                      ).toFixed(3)
                    )
                  : null;

              const result: TaskRunResult = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                taskTitle: task.title,
                mode: effectiveMode,
                durationMs: Number(durationMs.toFixed(0)),
                totalClicks: taskClicksRef.current,
                errorClicks: taskErrorsRef.current,
                errorRate: Number((taskErrorsRef.current / taskClicksRef.current).toFixed(3)),
                avgMovementTimeMs: avgMT,
                avgThroughputBps: avgIP,
                fittsSampleCount: samples.length,
                ...(effectiveMode === 'adaptive'
                  ? {
                      hitRatePct: Number(
                        ((taskHitsRef.current / task.steps.length) * 100).toFixed(1)
                      ),
                      mutationCount: taskMutationsRef.current,
                    }
                  : {}),
                completedAt: new Date().toLocaleTimeString('uk-UA'),
              };

              setCompletedRuns((prev) => {
                const updated = [result, ...prev];
                localStorage.setItem(STORAGE_RUNS_KEY, JSON.stringify(updated));
                return updated;
              });
              setLastRunFeedback(result);
              setActiveTaskId(null);
              setCurrentStepIndex(0);
            } else {
              setCurrentStepIndex((prev) => prev + 1);
            }
          } else {
            taskErrorsRef.current += 1;
          }
        }
      }
    },
    [engine, mode, activeTaskId, currentStepIndex, persistEngineState]
  );

  const recordPassiveAttention = useCallback(
    (moduleId: string, signalType: 'hover' | 'focus', durationMs: number) => {
      const effectiveMode = activeTaskId ? taskModeRef.current : mode;
      if (effectiveMode !== 'adaptive' || durationMs < 300) return;

      engine.recordAttentionSignal(moduleId, durationMs);
      setRelevance(engine.computeRelevance());
      persistEngineState();

      const modTitle = CRM_MODULES.find((m) => m.id === moduleId)?.title ?? moduleId;
      setPassiveStats((prev) => ({
        hovers: signalType === 'hover' ? prev.hovers + 1 : prev.hovers,
        focuses: signalType === 'focus' ? prev.focuses + 1 : prev.focuses,
        lastSignal: `${signalType === 'hover' ? 'hover' : 'focus/blur'} → «${modTitle}» (${Math.round(durationMs)} мс)`,
      }));
    },
    [engine, mode, activeTaskId, persistEngineState]
  );

  const loadDemoProfile = useCallback(
    (profileId: string) => {
      if (activeTaskId !== null) return;
      const profile = DEMO_PROFILES.find((p) => p.id === profileId);
      if (!profile) return;

      engine.reset();
      let latestPatch: MutationPatch | null = null;
      profile.sequence.forEach((modId) => {
        const p = engine.recordInteraction(modId, 4500);
        if (p) latestPatch = p;
      });

      const lastId = profile.sequence[profile.sequence.length - 1];
      setActiveModuleId(lastId);
      setQuickAccessIds(engine.getQuickAccessItems());
      setRelevance(engine.computeRelevance());
      setLastPatch(latestPatch);
      setLastAlgorithmLatencyMs(engine.getLastExecutionLatencyMs());
      setTotalClicks(0);
      setAdaptiveClicks(0);
      setTotalMutations(0);
      setSessionHits(0);
      lastEnterPerfRef.current = null;
      lastClickPointRef.current = null;
      persistEngineState();
    },
    [activeTaskId, engine, persistEngineState]
  );

  const updateEngineConfig = useCallback(
    (partial: Partial<EngineConfig>) => {
      engine.updateConfig(partial);
      const updated = engine.getConfig();
      setEngineConfig(updated);
      if (partial.sensitivityThreshold !== undefined) {
        setSensitivity(updated.sensitivityThreshold);
      }
      setRelevance(engine.computeRelevance());
    },
    [engine]
  );

  const saveSusScore = useCallback((targetMode: UIMode, score: number) => {
    const entry: SusResult = {
      id: `${Date.now()}`,
      mode: targetMode,
      score,
      completedAt: new Date().toLocaleTimeString('uk-UA'),
    };
    setSusResults((prev) => {
      const updated = [entry, ...prev];
      localStorage.setItem(STORAGE_SUS_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const clearExperimentData = useCallback(() => {
    setCompletedRuns([]);
    setSusResults([]);
    setFittsSamples([]);
    setLastRunFeedback(null);
    localStorage.removeItem(STORAGE_RUNS_KEY);
    localStorage.removeItem(STORAGE_SUS_KEY);
  }, []);

  const updateSensitivity = useCallback(
    (value: number) => {
      updateEngineConfig({ sensitivityThreshold: value });
    },
    [updateEngineConfig]
  );

  const rollback = useCallback(() => {
    const restored = engine.rollback();
    setQuickAccessIds(restored);
    setRelevance(engine.computeRelevance());
    persistEngineState();
  }, [engine, persistEngineState]);

  const reset = useCallback(() => {
    engine.reset();
    setQuickAccessIds([]);
    setRelevance([]);
    setLastPatch(null);
    setLastAlgorithmLatencyMs(null);
    setLastDomLatencyMs(null);
    setTotalClicks(0);
    setAdaptiveClicks(0);
    setTotalMutations(0);
    setSessionHits(0);
    setPassiveStats({
      hovers: 0,
      focuses: 0,
      lastSignal: 'Очікування подій DOM...',
    });
    setActiveModuleId('dashboard');
    setActiveTaskId(null);
    setCurrentStepIndex(0);
    lastEnterPerfRef.current = null;
    lastClickPointRef.current = null;
    localStorage.removeItem(STORAGE_ENGINE_KEY);
  }, [engine]);

  const sessionHitRatePct =
    adaptiveClicks > 0 ? Number(((sessionHits / adaptiveClicks) * 100).toFixed(1)) : 0;

  return {
    mode,
    setMode,
    engineConfig,
    updateEngineConfig,
    activeModuleId,
    quickAccessIds,
    relevance,
    lastPatch,
    lastAlgorithmLatencyMs,
    lastDomLatencyMs,
    sensitivity,
    totalClicks,
    totalMutations,
    sessionHitRatePct,
    passiveStats,
    activeTaskId,
    currentStepIndex,
    completedRuns,
    susResults,
    fittsSamples,
    lastRunFeedback,
    selectModule,
    recordPassiveAttention,
    loadDemoProfile,
    startTask,
    cancelTask,
    saveSusScore,
    clearExperimentData,
    updateSensitivity,
    rollback,
    reset,
    getMatrixSnapshot: () => engine.getTransitionMatrixSnapshot(),
  };
}