'use client';

import { useState } from 'react';
import {
  calculateSUS,
  exportReportToHTML,
  exportRunsToCSV,
  SUS_QUESTIONS,
  TaskRunResult,
} from '../core/fitts-metrics';
import { EngineConfig, MutationPatch } from '../core/adaptive-engine';
import { CRM_MODULES } from '../data/crm-modules';
import { SusResult, UIMode } from '../hooks/useAdaptiveUI';

interface ResearchDashboardProps {
  completedRuns: TaskRunResult[];
  susResults: SusResult[];
  lastPatch: MutationPatch | null;
  lastAlgorithmLatencyMs: number | null;
  lastDomLatencyMs: number | null;
  engineConfig: EngineConfig;
  matrixSnapshot: Record<string, Record<string, number>>;
  totalMutations: number;
  sessionHitRatePct: number;
  onUpdateConfig: (partial: Partial<EngineConfig>) => void;
  onSaveSus: (mode: UIMode, score: number) => void;
  onClearData: () => void;
}

const WEIGHT_PRESETS = [
  {
    label: 'Baseline 1: Тільки частота (100 / 0 / 0)',
    weights: { frequency: 1.0, dwell: 0.0, transition: 0.0 },
  },
  {
    label: 'Baseline 2: Частота + час (60 / 40 / 0)',
    weights: { frequency: 0.6, dwell: 0.4, transition: 0.0 },
  },
  {
    label: 'Повна модель: Збалансована (40 / 20 / 40)',
    weights: { frequency: 0.4, dwell: 0.2, transition: 0.4 },
  },
  {
    label: 'Фокус на переходах (20 / 10 / 70)',
    weights: { frequency: 0.2, dwell: 0.1, transition: 0.7 },
  },
];

function getModuleTitle(id: string): string {
  return CRM_MODULES.find((m) => m.id === id)?.title ?? id;
}

function averageNullable(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((acc, v) => acc + v, 0) / nums.length;
}

function fmt(val: number | null, digits = 2, suffix = ''): string {
  return val === null ? '—' : `${val.toFixed(digits)}${suffix}`;
}

export function ResearchDashboard({
  completedRuns,
  susResults,
  lastPatch,
  lastAlgorithmLatencyMs,
  lastDomLatencyMs,
  engineConfig,
  matrixSnapshot,
  totalMutations,
  sessionHitRatePct,
  onUpdateConfig,
  onSaveSus,
  onClearData,
}: ResearchDashboardProps) {
  const [susMode, setSusMode] = useState<UIMode>('adaptive');
  const [susAnswers, setSusAnswers] = useState<Array<number | null>>(
    Array(10).fill(null)
  );
  const [susSavedMsg, setSusSavedMsg] = useState<string | null>(null);

  const staticRuns = completedRuns.filter((r) => r.mode === 'static');
  const adaptiveRuns = completedRuns.filter((r) => r.mode === 'adaptive');

  const avgStaticTimeSec = averageNullable(
    staticRuns.map((r) => r.durationMs / 1000)
  );
  const avgAdaptiveTimeSec = averageNullable(
    adaptiveRuns.map((r) => r.durationMs / 1000)
  );

  const avgStaticIP = averageNullable(
    staticRuns
      .map((r) => r.avgThroughputBps)
      .filter((v): v is number => v !== null)
  );
  const avgAdaptiveIP = averageNullable(
    adaptiveRuns
      .map((r) => r.avgThroughputBps)
      .filter((v): v is number => v !== null)
  );

  const avgStaticErrPct = averageNullable(
    staticRuns.map((r) => r.errorRate * 100)
  );
  const avgAdaptiveErrPct = averageNullable(
    adaptiveRuns.map((r) => r.errorRate * 100)
  );

  const avgStaticSus = averageNullable(
    susResults.filter((s) => s.mode === 'static').map((s) => s.score)
  );
  const avgAdaptiveSus = averageNullable(
    susResults.filter((s) => s.mode === 'adaptive').map((s) => s.score)
  );

  const avgAdaptiveHitRate = averageNullable(
    adaptiveRuns
      .map((r) => r.hitRatePct)
      .filter((v): v is number => v !== undefined)
  );
  const avgAdaptiveMutations = averageNullable(
    adaptiveRuns
      .map((r) => r.mutationCount)
      .filter((v): v is number => v !== undefined)
  );

  const timeImprovementPct =
    avgStaticTimeSec !== null &&
    avgAdaptiveTimeSec !== null &&
    avgStaticTimeSec > 0
      ? ((avgStaticTimeSec - avgAdaptiveTimeSec) / avgStaticTimeSec) * 100
      : null;

  const effectiveAlgoLatencyMs =
    lastAlgorithmLatencyMs ?? lastPatch?.computeLatencyMs ?? null;

  // Теплова карта матриці M
  const activeNodeSet = new Set<string>();
  let maxMatrixWeight = 0;

  Object.entries(matrixSnapshot).forEach(([fromId, targets]) => {
    Object.entries(targets).forEach(([toId, weight]) => {
      if (weight > 0) {
        activeNodeSet.add(fromId);
        activeNodeSet.add(toId);
        if (weight > maxMatrixWeight) maxMatrixWeight = weight;
      }
    });
  });
  const activeNodes = Array.from(activeNodeSet);

  const handleWeightChange = (
    key: 'frequency' | 'dwell' | 'transition',
    newVal: number
  ) => {
    const clamped = Math.max(0, Math.min(1, Number(newVal.toFixed(2))));
    const otherKeys = (['frequency', 'dwell', 'transition'] as const).filter(
      (k) => k !== key
    );
    const remaining = Math.max(0, 1 - clamped);
    const currentOtherSum =
      engineConfig.weights[otherKeys[0]] + engineConfig.weights[otherKeys[1]];

    const updatedWeights = { ...engineConfig.weights, [key]: clamped };
    if (currentOtherSum > 0) {
      updatedWeights[otherKeys[0]] = Number(
        (
          (engineConfig.weights[otherKeys[0]] / currentOtherSum) *
          remaining
        ).toFixed(2)
      );
      updatedWeights[otherKeys[1]] = Number(
        Math.max(0, 1 - clamped - updatedWeights[otherKeys[0]]).toFixed(2)
      );
    } else {
      updatedWeights[otherKeys[0]] = Number((remaining / 2).toFixed(2));
      updatedWeights[otherKeys[1]] = Number(
        Math.max(0, 1 - clamped - updatedWeights[otherKeys[0]]).toFixed(2)
      );
    }

    onUpdateConfig({ weights: updatedWeights });
  };

  const answeredCount = susAnswers.filter((v) => v !== null).length;
  const allSusAnswered = answeredCount === 10;
  const currentSusPreview = allSusAnswered
    ? calculateSUS(susAnswers as number[])
    : null;

  const handleSusSubmit = () => {
    if (!allSusAnswered) return;
    const score = calculateSUS(susAnswers as number[]);
    onSaveSus(susMode, score);
    setSusSavedMsg(
      `Збережено оцінку SUS для режиму «${
        susMode === 'adaptive' ? 'Адаптивний Split UI' : 'Статичний UI'
      }»: ${score} / 100`
    );
    setSusAnswers(Array(10).fill(null));
  };

  const handleExportCSV = () => {
    if (completedRuns.length === 0) return;
    const csvContent = exportRunsToCSV(completedRuns, susResults);
    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'adaptive-ui-experiment-results.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportHTML = () => {
    if (completedRuns.length === 0) return;
    const htmlContent = exportReportToHTML(
      completedRuns,
      susResults,
      effectiveAlgoLatencyMs,
      lastDomLatencyMs
    );
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'adaptive-ui-report.html';
    link.click();
    URL.revokeObjectURL(url);
  };

  const maxTimeBar = Math.max(avgStaticTimeSec ?? 0, avgAdaptiveTimeSec ?? 0, 1);
  const maxIpBar = Math.max(avgStaticIP ?? 0, avgAdaptiveIP ?? 0, 1);

  return (
    <div className="space-y-6">
      {/* 1. Шапка аналітики та експорт */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Аналітика експерименту та науковий стенд (Розділ 4)
          </h2>
          <p className="text-sm text-slate-500">
            Проходжень: Статичний ({staticRuns.length}) • Адаптивний ({adaptiveRuns.length}) • Анкет SUS ({susResults.length})
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleExportHTML}
            disabled={completedRuns.length === 0}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition"
          >
            📄 Звіт для Word / PDF (.html)
          </button>
          <button
            onClick={handleExportCSV}
            disabled={completedRuns.length === 0}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 transition"
          >
            ⬇ Експорт у CSV (Excel)
          </button>
          <button
            onClick={onClearData}
            className="px-3 py-2 text-sm font-medium rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition"
          >
            Очистити статистику
          </button>
        </div>
      </div>

      {/* 2. Перевірка нефункціональної вимоги NFR-1 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 uppercase font-semibold">
            Час виконання алгоритму (NFR-1: &lt; 50 мс)
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {effectiveAlgoLatencyMs !== null ? `${effectiveAlgoLatencyMs} мс` : '—'}
          </p>
          <p className="text-xs text-emerald-700 mt-1">
            {effectiveAlgoLatencyMs !== null && effectiveAlgoLatencyMs < 50
              ? '✓ Повний цикл recordInteraction() у межах норми'
              : 'Зробіть перехід в адаптивному режимі для заміру'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 uppercase font-semibold">
            Час до наступного кадру UI (rAF, орієнтир &lt; 16 мс)
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {lastDomLatencyMs !== null ? `${lastDomLatencyMs} мс` : '—'}
          </p>
          <p className="text-xs text-emerald-700 mt-1">
            {lastDomLatencyMs !== null && lastDomLatencyMs < 16
              ? '✓ У межах кадру 60 FPS'
              : 'Оновіть панель швидкого доступу'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 uppercase font-semibold">
            Прискорення часу виконання (T_task)
          </p>
          <p className="text-2xl font-bold text-blue-700 mt-1">
            {timeImprovementPct !== null
              ? `${timeImprovementPct > 0 ? '+' : ''}${timeImprovementPct.toFixed(1)}%`
              : '—'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Порівнюйте однакові сценарії в обох режимах
          </p>
        </div>
      </div>

      {/* 3. Науковий стенд: налаштування параметрів моделі */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Стенд налаштування параметрів детермінованої моделі
            </h3>
            <p className="text-xs text-slate-500">
              Порівняння базових методів (Baseline 1, Baseline 2) із повною моделлю (w₁ + w₂ + w₃ = 1), гістерезисом (δ) та затуханням (α).
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {WEIGHT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onUpdateConfig({ weights: preset.weights })}
                className="text-xs px-2.5 py-1.5 rounded-md border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-blue-400 text-slate-700 transition"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 pt-1">
          <label className="bg-slate-50 rounded-lg p-3 space-y-1.5 text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Частота (w₁)</span>
              <span className="text-blue-700 font-bold">
                {Math.round(engineConfig.weights.frequency * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={engineConfig.weights.frequency}
              onChange={(e) => handleWeightChange('frequency', Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>

          <label className="bg-slate-50 rounded-lg p-3 space-y-1.5 text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Час фокусу (w₂)</span>
              <span className="text-blue-700 font-bold">
                {Math.round(engineConfig.weights.dwell * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={engineConfig.weights.dwell}
              onChange={(e) => handleWeightChange('dwell', Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>

          <label className="bg-slate-50 rounded-lg p-3 space-y-1.5 text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Переходи (w₃)</span>
              <span className="text-blue-700 font-bold">
                {Math.round(engineConfig.weights.transition * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={engineConfig.weights.transition}
              onChange={(e) => handleWeightChange('transition', Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>

          <label className="bg-slate-50 rounded-lg p-3 space-y-1.5 text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Гістерезис (δ)</span>
              <span className="text-blue-700 font-bold">
                {engineConfig.hysteresisDelta.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.25}
              step={0.01}
              value={engineConfig.hysteresisDelta}
              onChange={(e) =>
                onUpdateConfig({ hysteresisDelta: Number(e.target.value) })
              }
              className="w-full accent-blue-600"
            />
          </label>

          <label className="bg-slate-50 rounded-lg p-3 space-y-1.5 text-xs">
            <div className="flex justify-between font-medium text-slate-700">
              <span>Затухання (α)</span>
              <span className="text-blue-700 font-bold">
                {engineConfig.stepDecay.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1}
              step={0.05}
              value={engineConfig.stepDecay}
              onChange={(e) =>
                onUpdateConfig({ stepDecay: Number(e.target.value) })
              }
              className="w-full accent-blue-600"
            />
          </label>
        </div>
      </section>

      {/* 4. Візуальне порівняння та Теплова карта матриці M */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Порівняння метрик ефективності (середні значення)
          </h3>

          <div className="space-y-2">
            <div className="flex justify-between text-xs font-medium text-slate-700">
              <span>Середній час виконання завдання (менше — краще)</span>
            </div>
            <div className="space-y-1.5">
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Статичний UI</span>
                  <span className="font-semibold">{fmt(avgStaticTimeSec, 2, ' с')}</span>
                </div>
                <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-500 rounded-full transition-all"
                    style={{
                      width: `${avgStaticTimeSec !== null ? (avgStaticTimeSec / maxTimeBar) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs text-blue-700 mb-1">
                  <span>Адаптивний Split UI</span>
                  <span className="font-semibold">{fmt(avgAdaptiveTimeSec, 2, ' с')}</span>
                </div>
                <div className="h-3 bg-blue-50 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{
                      width: `${avgAdaptiveTimeSec !== null ? (avgAdaptiveTimeSec / maxTimeBar) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs font-medium text-slate-700">
              <span>Наближена пропускна здатність Фіттса IP (більше — краще)</span>
            </div>
            <div className="space-y-1.5">
              <div>
                <div className="flex justify-between text-xs text-slate-600 mb-1">
                  <span>Статичний UI</span>
                  <span className="font-semibold">{fmt(avgStaticIP, 2, ' біт/с')}</span>
                </div>
                <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-500 rounded-full transition-all"
                    style={{
                      width: `${avgStaticIP !== null ? (avgStaticIP / maxIpBar) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs text-blue-700 mb-1">
                  <span>Адаптивний Split UI</span>
                  <span className="font-semibold">{fmt(avgAdaptiveIP, 2, ' біт/с')}</span>
                </div>
                <div className="h-3 bg-blue-50 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all"
                    style={{
                      width: `${avgAdaptiveIP !== null ? (avgAdaptiveIP / maxIpBar) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 text-xs">
            <div className="bg-slate-50 rounded-lg p-3">
              <p className="text-slate-500">Error Rate (Стат. / Адапт.)</p>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {fmt(avgStaticErrPct, 1, '%')} / {fmt(avgAdaptiveErrPct, 1, '%')}
              </p>
            </div>
            <div className="bg-blue-50/70 rounded-lg p-3">
              <p className="text-blue-700">Оцінка SUS (Стат. / Адапт.)</p>
              <p className="text-sm font-bold text-blue-950 mt-1">
                {fmt(avgStaticSus, 1)} / {fmt(avgAdaptiveSus, 1)}
              </p>
            </div>
            <div className="bg-emerald-50/70 rounded-lg p-3">
              <p className="text-emerald-700">Hit Rate@5 (Сценарії / Сесія)</p>
              <p className="text-sm font-bold text-emerald-950 mt-1">
                {fmt(avgAdaptiveHitRate, 1, '%')} / {sessionHitRatePct.toFixed(1)}%
              </p>
            </div>
            <div className="bg-amber-50/70 rounded-lg p-3">
              <p className="text-amber-800">Стабільність (Мутації: Сцен. / Сесія)</p>
              <p className="text-sm font-bold text-amber-950 mt-1">
                {fmt(avgAdaptiveMutations, 1)} / {totalMutations}
              </p>
            </div>
          </div>
        </section>

        {/* Теплова карта матриці переходів M */}
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Теплова карта матриці переходів M (Звідки → Куди)
          </h3>
          <p className="text-xs text-slate-500 mb-3">
            Інтенсивність кольору відображає силу зв&apos;язку між модулями з урахуванням часового затухання.
          </p>

          {activeNodes.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Зробіть кілька переходів або завантажте демо-профіль, щоб побудувати теплову карту.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    <th className="p-1.5 text-left text-slate-500 border border-slate-200 bg-slate-50">
                      i \ j
                    </th>
                    {activeNodes.map((colId) => (
                      <th
                        key={colId}
                        className="p-1.5 text-center font-medium text-slate-700 border border-slate-200 bg-slate-50 max-w-[76px] truncate"
                        title={getModuleTitle(colId)}
                      >
                        {getModuleTitle(colId)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeNodes.map((rowId) => (
                    <tr key={rowId}>
                      <th
                        className="p-1.5 text-left font-medium text-slate-700 border border-slate-200 bg-slate-50 whitespace-nowrap"
                        title={getModuleTitle(rowId)}
                      >
                        {getModuleTitle(rowId)}
                      </th>
                      {activeNodes.map((colId) => {
                        const val = matrixSnapshot[rowId]?.[colId] ?? 0;
                        const intensity =
                          maxMatrixWeight > 0 ? val / maxMatrixWeight : 0;

                        const cellStyle =
                          val === 0
                            ? 'bg-white text-slate-300'
                            : intensity > 0.7
                              ? 'bg-blue-600 text-white font-semibold'
                              : intensity > 0.35
                                ? 'bg-blue-300 text-blue-950 font-medium'
                                : 'bg-blue-100 text-blue-900';

                        return (
                          <td
                            key={colId}
                            title={`${getModuleTitle(rowId)} → ${getModuleTitle(colId)}: ${val.toFixed(2)}`}
                            className={`p-1.5 text-center border border-slate-200 ${cellStyle}`}
                          >
                            {val > 0 ? val.toFixed(1) : '·'}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* 5. Журнал пройдених сценаріїв (усі 9 стовпців узгоджено 1-в-1) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Журнал експериментальних проходжень
        </h3>
        {completedRuns.length === 0 ? (
          <p className="text-sm text-slate-500">
            Ще немає завершених сценаріїв. Поверніться у «Робочий простір CRM» та запустіть будь-який тестовий сценарій.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3">Сценарій</th>
                  <th className="py-2 px-2">Режим</th>
                  <th className="py-2 px-2">Час (с)</th>
                  <th className="py-2 px-2">Кліки</th>
                  <th className="py-2 px-2">Помилки</th>
                  <th className="py-2 px-2">Фіттс IP</th>
                  <th className="py-2 px-2">Hit@5</th>
                  <th className="py-2 px-2">Мутації</th>
                  <th className="py-2 pl-2 text-right">Завершено</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {completedRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-2 pr-3 font-medium text-slate-800">
                      {run.taskTitle}
                    </td>
                    <td className="py-2 px-2">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          run.mode === 'adaptive'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {run.mode === 'adaptive' ? 'Адаптивний' : 'Статичний'}
                      </span>
                    </td>
                    <td className="py-2 px-2 font-semibold">
                      {(run.durationMs / 1000).toFixed(2)}
                    </td>
                    <td className="py-2 px-2">{run.totalClicks}</td>
                    <td className="py-2 px-2">{run.errorClicks}</td>
                    <td className="py-2 px-2 text-blue-700 font-medium">
                      {run.avgThroughputBps !== null
                        ? `${run.avgThroughputBps.toFixed(2)} біт/с`
                        : '—'}
                    </td>
                    <td className="py-2 px-2 text-emerald-700 font-medium">
                      {run.hitRatePct !== undefined
                        ? `${run.hitRatePct.toFixed(0)}%`
                        : '—'}
                    </td>
                    <td className="py-2 px-2 text-slate-700">
                      {run.mutationCount !== undefined ? run.mutationCount : '—'}
                    </td>
                    <td className="py-2 pl-2 text-right text-xs text-slate-500">
                      {run.completedAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 6. Анкета оцінки зручності SUS (обов'язкові 10 відповідей) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Опитувальник System Usability Scale (SUS)
            </h3>
            <p className="text-xs text-slate-500">
              Оцініть усі 10 тверджень від 1 (категорично не згоден) до 5 (повністю згоден). Заповнено: {answeredCount} / 10.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-600">Оцінюємо режим:</span>
            <select
              value={susMode}
              onChange={(e) => setSusMode(e.target.value as UIMode)}
              className="border border-slate-300 rounded-md px-2.5 py-1.5 text-sm bg-white"
            >
              <option value="static">Статичний UI</option>
              <option value="adaptive">Адаптивний Split UI</option>
            </select>
          </div>
        </div>

        <div className="space-y-3">
          {SUS_QUESTIONS.map((question, idx) => (
            <div
              key={idx}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-b border-slate-100 last:border-0"
            >
              <span className="text-sm text-slate-800">{question}</span>
              <div className="flex gap-1.5 shrink-0">
                {[1, 2, 3, 4, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() =>
                      setSusAnswers((prev) =>
                        prev.map((a, i) => (i === idx ? val : a))
                      )
                    }
                    className={`w-8 h-8 rounded-md text-xs font-semibold transition ${
                      susAnswers[idx] === val
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={!allSusAnswered}
            onClick={handleSusSubmit}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            {allSusAnswered && currentSusPreview !== null
              ? `Зберегти оцінку SUS (бал: ${currentSusPreview})`
              : `Відповідайте на всі питання (${answeredCount}/10)`}
          </button>
          {susSavedMsg && (
            <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
              {susSavedMsg}
            </span>
          )}
        </div>
      </section>
    </div>
  );
}