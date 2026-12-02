'use client';

import { useState } from 'react';
import { CRM_MODULES, EXPERIMENT_TASKS, DEMO_PROFILES } from '../src/data/crm-modules';
import { ActiveTab } from '../src/core/types';
import { useAdaptiveUI } from '../src/hooks/useAdaptiveUI';
import { ControlPanel } from '../src/components/ControlPanel';
import { StaticSidebar } from '../src/components/StaticSidebar';
import { QuickAccessBar } from '../src/components/QuickAccessBar';
import { ResearchDashboard } from '../src/components/ResearchDashboard';
import { ModuleWorkspace } from '../src/components/ModuleWorkspace';

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');

  const {
    mode,
    setMode,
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
    lastRunFeedback,
    totalMutations,
    sessionHitRatePct,
    selectModule,
    engineConfig,
    updateEngineConfig,
    loadDemoProfile,
    startTask,
    cancelTask,
    saveSusScore,
    clearExperimentData,
    updateSensitivity,
    rollback,
    reset,
    getMatrixSnapshot,
    passiveStats,
    recordPassiveAttention,
    lastAlgorithmLatencyMs,
  } = useAdaptiveUI();

  const [cleanStartTask, setCleanStartTask] = useState<boolean>(false);

  const activeModule = CRM_MODULES.find((m) => m.id === activeModuleId)!;
  const activeTask = EXPERIMENT_TASKS.find((t) => t.id === activeTaskId);
  const quickAccessModules = quickAccessIds
    .map((id) => CRM_MODULES.find((m) => m.id === id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <ControlPanel
        activeTab={activeTab}
        onTabChange={setActiveTab}
        mode={mode}
        onModeChange={setMode}
        sensitivity={sensitivity}
        onSensitivityChange={updateSensitivity}
        totalClicks={totalClicks}
        totalMutations={totalMutations}
        sessionHitRatePct={sessionHitRatePct}
        completedRunsCount={completedRuns.length}
        computeLatencyMs={lastAlgorithmLatencyMs ?? lastPatch?.computeLatencyMs ?? null}
        domLatencyMs={lastDomLatencyMs}
        onRollback={rollback}
        onReset={reset}
      />

      {activeTab === 'research' ? (
        <main className="flex-1 p-6 max-w-6xl w-full mx-auto">
          <ResearchDashboard
            completedRuns={completedRuns}
            susResults={susResults}
            lastPatch={lastPatch}
            lastDomLatencyMs={lastDomLatencyMs}
            engineConfig={engineConfig}
            totalMutations={totalMutations}
            sessionHitRatePct={sessionHitRatePct}
            matrixSnapshot={getMatrixSnapshot()}
            onUpdateConfig={updateEngineConfig}
            onSaveSus={saveSusScore}
            onClearData={clearExperimentData}
            lastAlgorithmLatencyMs={lastAlgorithmLatencyMs}
          />
        </main>
      ) : (
        <div className="flex flex-1">
          <StaticSidebar
            activeModuleId={activeModuleId}
            onSelectModule={selectModule}
            onPassiveAttention={recordPassiveAttention}
          />

          <main className="flex-1 p-6 space-y-6">
            {/* Панель експериментальних сценаріїв */}
            <section className="bg-amber-50/70 border border-amber-200 rounded-xl p-4">
              {!activeTask ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-amber-950">
                      Тестові сценарії для експерименту (замір часу, помилок та закону Фіттса)
                    </h2>
                    <label className="flex items-center gap-1.5 text-xs text-amber-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cleanStartTask}
                        onChange={(e) => setCleanStartTask(e.target.checked)}
                        className="accent-amber-600"
                      />
                      <span>Чистий старт (скидати профіль перед запуском)</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {EXPERIMENT_TASKS.map((task) => (
                      <button
                        key={task.id}
                        onClick={() => startTask(task.id, cleanStartTask)}
                        className="px-3 py-1.5 text-sm rounded-lg bg-white border border-amber-300 text-amber-950 hover:bg-amber-100 transition font-medium"
                      >
                        ▶ {task.title}
                      </button>
                    ))}
                  </div>
                  {lastRunFeedback && (
                    <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      Завершено «{lastRunFeedback.taskTitle}» (
                      {lastRunFeedback.mode === 'adaptive' ? 'Адаптивний' : 'Статичний'}):{' '}
                      <strong>{(lastRunFeedback.durationMs / 1000).toFixed(2)} с</strong>, кліків:{' '}
                      <strong>{lastRunFeedback.totalClicks}</strong>, помилок:{' '}
                      <strong>{lastRunFeedback.errorClicks}</strong>, Фіттс IP:{' '}
                      <strong>{lastRunFeedback.avgThroughputBps !== null ? `${lastRunFeedback.avgThroughputBps} біт/с` : '—'}</strong>.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-amber-950">
                      Виконується: {activeTask.title}
                    </h2>
                    <button
                      onClick={cancelTask}
                      className="text-xs px-2.5 py-1 rounded-md border border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
                    >
                      Скасувати
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {activeTask.steps.map((stepId, idx) => {
                      const modTitle =
                        CRM_MODULES.find((m) => m.id === stepId)?.title ?? stepId;
                      const isDone = idx < currentStepIndex;
                      const isCurrent = idx === currentStepIndex;
                      return (
                        <span
                          key={`${stepId}-${idx}`}
                          className={`px-2.5 py-1 rounded-md border text-xs font-medium ${
                            isDone
                              ? 'bg-emerald-100 border-emerald-300 text-emerald-800 line-through'
                              : isCurrent
                                ? 'bg-amber-500 border-amber-600 text-white shadow-xs'
                                : 'bg-white border-slate-200 text-slate-500'
                          }`}
                        >
                          {idx + 1}. {modTitle}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Швидке завантаження демо-профілів або чистий старт для демонстрації на захисті */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Профіль демонстрації:</span>
              <button
                onClick={reset}
                title="Очистити історію та продемонструвати відсутність проблеми холодного старту"
                className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-800 hover:bg-emerald-100 font-medium transition"
              >
                ✨ Новий користувач (з нуля)
              </button>
              {DEMO_PROFILES.map((profile) => (
                <button
                  key={profile.id}
                  onClick={() => loadDemoProfile(profile.id)}
                  title={profile.roleDescription}
                  className="px-2.5 py-1 rounded-md bg-white border border-slate-300 text-slate-700 hover:border-blue-400 hover:text-blue-700 transition"
                >
                  👤 {profile.label}
                </button>
              ))}
            </div>

            {/* Динамічна адаптивна зона Split UI */}
            {mode === 'adaptive' && (
              <QuickAccessBar
                modules={quickAccessModules}
                activeModuleId={activeModuleId}
                sensitivity={sensitivity}
                onSelectModule={selectModule}
                relevance={relevance}
              />
            )}

            {/* Картка поточного модуля */}
            <ModuleWorkspace
              module={activeModule}
              totalClicks={totalClicks}
              passiveStats={passiveStats}
            />

            {/* Живий монітор релевантності */}
            <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Що відбувається «під капотом» (топ-6 за релевантністю R)
              </h3>

              {relevance.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Поки що немає зібраної телеметрії. Натисніть на будь-який пункт меню зліва.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2 pr-4">Модуль</th>
                        <th className="py-2 px-3">Загальний бал (R)</th>
                        <th className="py-2 px-3">Частота (40%)</th>
                        <th className="py-2 px-3">Час роботи (20%)</th>
                        <th className="py-2 pl-3">Імовірність переходу (40%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {relevance.slice(0, 6).map((item) => {
                        const mod = CRM_MODULES.find((m) => m.id === item.id);
                        return (
                          <tr key={item.id}>
                            <td className="py-2 pr-4 font-medium text-slate-800">
                              {mod?.title ?? item.id}
                            </td>
                            <td className="py-2 px-3 font-semibold text-blue-700">
                              {item.totalScore.toFixed(3)}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {item.normFrequency.toFixed(2)}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {item.normDwell.toFixed(2)}
                            </td>
                            <td className="py-2 pl-3 text-slate-600">
                              {item.transitionProb.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </main>
        </div>
      )}
    </div>
  );
}