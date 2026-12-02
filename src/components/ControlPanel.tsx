'use client';

import { ActiveTab, UIMode } from '../core/types';

interface ControlPanelProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  mode: UIMode;
  onModeChange: (mode: UIMode) => void;
  sensitivity: number;
  onSensitivityChange: (value: number) => void;
  totalClicks: number;
  completedRunsCount: number;
  computeLatencyMs: number | null;
  domLatencyMs: number | null;
  totalMutations?: number;
  sessionHitRatePct?: number;
  onRollback: () => void;
  onReset: () => void;
}

export function ControlPanel({
  activeTab,
  onTabChange,
  mode,
  onModeChange,
  sensitivity,
  onSensitivityChange,
  totalClicks,
  completedRunsCount,
  computeLatencyMs,
  domLatencyMs,
  totalMutations,
  sessionHitRatePct,
  onRollback,
  onReset,
}: ControlPanelProps) {
  return (
    <header className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            Adaptive Split UI — CRM Прототип
          </h1>
          <p className="text-xs text-slate-500">
            Кліків: {totalClicks} • Пройдено сценаріїв: {completedRunsCount}
            {totalMutations !== undefined && ` • Мутацій: ${totalMutations}`}
            {sessionHitRatePct !== undefined && totalClicks > 0 && ` • Hit@5: ${sessionHitRatePct}%`}
            {computeLatencyMs !== null && ` • Розрахунок: ${computeLatencyMs} мс`}
            {domLatencyMs !== null && ` • DOM: ${domLatencyMs} мс`}
          </p>
        </div>

        {/* Перемикач вкладок: Робочий простір / Аналітика */}
        <div className="flex rounded-lg bg-slate-100 p-1 text-sm">
          <button
            onClick={() => onTabChange('workspace')}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              activeTab === 'workspace'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Робочий простір CRM
          </button>
          <button
            onClick={() => onTabChange('research')}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              activeTab === 'research'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Аналітика експерименту ({completedRunsCount})
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        {/* Перемикач режиму експерименту */}
        <div className="flex rounded-lg bg-slate-100 p-1 text-sm">
          <button
            onClick={() => onModeChange('static')}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              mode === 'static'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Статичний UI
          </button>
          <button
            onClick={() => onModeChange('adaptive')}
            className={`px-3 py-1.5 rounded-md font-medium transition ${
              mode === 'adaptive'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Адаптивний Split UI
          </button>
        </div>

        {/* Поріг чутливості адаптації (FR-5) */}
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <span>Чутливість ({sensitivity} дії):</span>
          <input
            type="range"
            min={1}
            max={6}
            value={sensitivity}
            onChange={(e) => onSensitivityChange(Number(e.target.value))}
            className="w-24 accent-blue-600"
          />
        </label>

        {/* Кнопки відкату та скидання (FR-4) */}
        <div className="flex gap-2">
          <button
            onClick={onRollback}
            className="px-3 py-1.5 text-sm rounded-md border border-slate-300 bg-white hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            Відкат
          </button>
          <button
            onClick={onReset}
            className="px-3 py-1.5 text-sm rounded-md border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            Скинути
          </button>
        </div>
      </div>
    </header>
  );
}