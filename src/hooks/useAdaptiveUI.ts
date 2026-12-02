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
  const [mode, setMode] = useState<UIMode>('adaptive');
  const [activeModuleId, setActiveModuleId] = useState<string>('dashboard');
  const [quickAccessIds, setQuickAccessIds] = useState<string[]>([]);
  const [relevance, setRelevance] = useState<RelevanceBreakdown[]>([]);
  const [lastPatch, setLastPatch] = useState<MutationPatch | null>(null);
  const [lastDomLatencyMs, setLastDomLatencyMs] = useState<number | null>(null);
  const [sensitivity, setSensitivity] = useState<number>(2);
  const [totalClicks, setTotalClicks] = useState<number>(0);
  const [totalMutations, setTotalMutations] = useState<number>(0);
  const [sessionHits, setSessionHits] = useState<number>(0);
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

  const lastEnterTimeRef = useRef<number | null>(null);
  const lastClickPointRef = useRef<ClickPoint | null>(null);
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

  // Відновлення збережених результатів і навченого профілю після монтування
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

  const startTask = useCallback((taskId: string) => {
    setActiveTaskId(taskId);
    setCurrentStepIndex(0);
    setLastRunFeedback(null);
    taskStartTimeRef.current = performance.now();
    taskClicksRef.current = 0;
    taskErrorsRef.current = 0;
    taskFittsRef.current = [];
    taskHitsRef.current = 0;
    taskMutationsRef.current = 0;
    lastClickPointRef.current = null;
  }, []);

  const cancelTask = useCallback(() => {
    setActiveTaskId(null);
    setCurrentStepIndex(0);
  }, []);

  const selectModule = useCallback(
    (moduleId: string, event?: React.MouseEvent<HTMLElement>) => {
      const nowWall = Date.now();
      const nowPerf = performance.now();

      const dwellTimeMs = lastEnterTimeRef.current
        ? nowWall - lastEnterTimeRef.current
        : 0;
      lastEnterTimeRef.current = nowWall;

      let fittsSample: FittsSample | null = null;
      if (event) {
        const currPoint: ClickPoint = {
          x: event.clientX,
          y: event.clientY,
          timestamp: nowPerf,
        };
        if (lastClickPointRef.current) {
          const rect = event.currentTarget.getBoundingClientRect();
          fittsSample = calculateFittsSample(
            lastClickPointRef.current,
            currPoint,
            rect,
            moduleId,
            mode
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

      const wasInQuickAccess = engine.getQuickAccessItems().includes(moduleId);
      if (wasInQuickAccess) {
        setSessionHits((prev) => prev + 1);
      }

      const patch = engine.recordInteraction(moduleId, dwellTimeMs);
      if (patch) {
        const domStart = performance.now();
        setLastPatch(patch);
        setQuickAccessIds(patch.nextItems);
        setTotalMutations((prev) => prev + 1);
        if (activeTaskId) {
          taskMutationsRef.current += 1;
        }
        requestAnimationFrame(() => {
          setLastDomLatencyMs(Number((performance.now() - domStart).toFixed(2)));
        });
      } else {
        setQuickAccessIds(engine.getQuickAccessItems());
      }

      setRelevance(engine.computeRelevance(nowWall));
      persistEngineState();

      if (activeTaskId) {
        const task = EXPERIMENT_TASKS.find((t) => t.id === activeTaskId);
        if (task) {
          taskClicksRef.current += 1;
          const expectedModuleId = task.steps[currentStepIndex];

          if (moduleId === expectedModuleId) {
            if (wasInQuickAccess) {
              taskHitsRef.current += 1;
            }
            const isLastStep = currentStepIndex === task.steps.length - 1;
            if (isLastStep) {
              const durationMs = performance.now() - taskStartTimeRef.current;
              const samples = taskFittsRef.current;
              const avgMT =
                samples.length > 0
                  ? samples.reduce((acc, s) => acc + s.movementTimeMs, 0) / samples.length
                  : 0;
              const avgIP =
                samples.length > 0
                  ? samples.reduce((acc, s) => acc + s.throughputBps, 0) / samples.length
                  : 0;

              const result: TaskRunResult = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                taskTitle: task.title,
                mode,
                durationMs: Number(durationMs.toFixed(0)),
                totalClicks: taskClicksRef.current,
                errorClicks: taskErrorsRef.current,
                errorRate: Number((taskErrorsRef.current / taskClicksRef.current).toFixed(3)),
                avgMovementTimeMs: Number(avgMT.toFixed(0)),
                avgThroughputBps: Number(avgIP.toFixed(3)),
                hitRatePct: Number(((taskHitsRef.current / task.steps.length) * 100).toFixed(1)),
                mutationCount: taskMutationsRef.current,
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
      if (durationMs < 300) return;

      engine.recordAttentionSignal(moduleId, durationMs);
      setRelevance(engine.computeRelevance());

      const modTitle = CRM_MODULES.find((m) => m.id === moduleId)?.title ?? moduleId;
      setPassiveStats((prev) => ({
        hovers: signalType === 'hover' ? prev.hovers + 1 : prev.hovers,
        focuses: signalType === 'focus' ? prev.focuses + 1 : prev.focuses,
        lastSignal: `${signalType === 'hover' ? 'hover' : 'focus/blur'} → «${modTitle}» (${Math.round(durationMs)} мс)`,
      }));
    },
    [engine]
  );

  // Миттєве завантаження демо-профілю для демонстрації на захисті
  const loadDemoProfile = useCallback(
    (profileId: string) => {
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
      if (latestPatch) setLastPatch(latestPatch);
      setTotalClicks((prev) => prev + profile.sequence.length);
      persistEngineState();
    },
    [engine, persistEngineState]
  );

  const updateEngineConfig = useCallback(
    (partial: Partial<EngineConfig>) => {
      engine.updateConfig(partial);
      const updated = engine.getConfig();
      setEngineConfig(updated);
      if (partial.sensitivityThreshold !== undefined) {
        setSensitivity(partial.sensitivityThreshold);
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
    setLastDomLatencyMs(null);
    setTotalClicks(0);
    setActiveModuleId('dashboard');
    setActiveTaskId(null);
    setCurrentStepIndex(0);
    setTotalMutations(0);
    setSessionHits(0);
    lastEnterTimeRef.current = null;
    lastClickPointRef.current = null;
    localStorage.removeItem(STORAGE_ENGINE_KEY);
    setPassiveStats({
      hovers: 0,
      focuses: 0,
      lastSignal: 'Очікування подій DOM...',
    });
  }, [engine]);

  const sessionHitRatePct =
    totalClicks > 0 ? Number(((sessionHits / totalClicks) * 100).toFixed(1)) : 0;

  return {
    mode,
    setMode,
    engineConfig,
    updateEngineConfig,
    activeModuleId,
    quickAccessIds,
    relevance,
    lastPatch,
    lastDomLatencyMs,
    sensitivity,
    totalClicks,
    activeTaskId,
    currentStepIndex,
    completedRuns,
    susResults,
    fittsSamples,
    lastRunFeedback,
    totalMutations,
    sessionHits,
    sessionHitRatePct,
    selectModule,
    loadDemoProfile,
    startTask,
    cancelTask,
    saveSusScore,
    clearExperimentData,
    updateSensitivity,
    rollback,
    reset,
    getMatrixSnapshot: () => engine.getTransitionMatrixSnapshot(),
    passiveStats,
    recordPassiveAttention,
  };
}