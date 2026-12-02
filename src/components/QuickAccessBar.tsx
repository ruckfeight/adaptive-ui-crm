'use client';

import { CrmModule, RelevanceBreakdown } from '../core/types';

interface QuickAccessBarProps {
  modules: CrmModule[];
  relevance: RelevanceBreakdown[];
  activeModuleId: string;
  sensitivity: number;
  onSelectModule: (moduleId: string, event: React.MouseEvent<HTMLElement>) => void;
}

function buildExplainabilityTooltip(metrics?: RelevanceBreakdown): string {
  if (!metrics) {
    return 'Додано на панель швидкого доступу за історією взаємодії.';
  }

  const reasons: string[] = [];
  if (metrics.transitionProb >= 0.35) {
    reasons.push(`регулярний перехід після поточного модуля (${Math.round(metrics.transitionProb * 100)}%)`);
  }
  if (metrics.normFrequency >= 0.5) {
    reasons.push('висока частота звернень');
  }
  if (metrics.normDwell >= 0.5) {
    reasons.push('тривалий час активної роботи');
  }

  const reasonText =
    reasons.length > 0
      ? reasons.join(', ')
      : 'збалансована комбінація частоти, часу та переходів';

  return `Релевантність R = ${metrics.totalScore.toFixed(2)} • Причина: ${reasonText}.`;
}

export function QuickAccessBar({
  modules,
  relevance,
  activeModuleId,
  sensitivity,
  onSelectModule,
}: QuickAccessBarProps) {
  const scoreMap = new Map(relevance.map((r) => [r.id, r]));

  // Сортуємо елементи панелі за актуальним балом R для наочності пріоритету
  const rankedModules = [...modules].sort((a, b) => {
    const scoreA = scoreMap.get(a.id)?.totalScore ?? 0;
    const scoreB = scoreMap.get(b.id)?.totalScore ?? 0;
    return scoreB - scoreA;
  });

  return (
    <section
      aria-label="Адаптивна панель швидкого доступу"
      className="bg-blue-50/70 border border-blue-200 rounded-xl p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-semibold text-blue-900">
            Швидкий доступ (адаптивна зона Split UI + масштабування за Фіттсом)
          </h2>
          <p className="text-xs text-blue-700/80">
            Розмір цільових кнопок автоматично збільшується для найімовірніших наступних дій
          </p>
        </div>
        <span className="text-xs text-blue-700 bg-white/80 px-2.5 py-1 rounded-md border border-blue-200">
          Поріг оновлення: {sensitivity} дії
        </span>
      </div>

      {rankedModules.length === 0 ? (
        <p className="text-sm text-blue-800/70">
          Зробіть кілька переходів у меню зліва або оберіть готовий демо-профіль вище, щоб алгоритм сформував адаптивну панель.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {rankedModules.map((mod, idx) => {
            const isActive = mod.id === activeModuleId;
            const metrics = scoreMap.get(mod.id);
            const transitionPct = metrics
              ? Math.round(metrics.transitionProb * 100)
              : 0;

            // Адаптивне масштабування цілі W відповідно до закону Фіттса та WCAG 2.2
            const sizeClasses =
              idx === 0
                ? 'min-h-[56px] px-6 py-2.5 text-base font-semibold shadow-sm'
                : idx === 1
                  ? 'min-h-[50px] px-5 py-2 text-sm font-semibold'
                  : 'min-h-[44px] px-4 py-2 text-sm font-medium';

            return (
              <button
                key={mod.id}
                title={buildExplainabilityTooltip(metrics)}
                onClick={(e) => onSelectModule(mod.id, e)}
                className={`min-w-[44px] rounded-xl transition flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${sizeClasses} ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : idx === 0
                      ? 'bg-white text-blue-950 border-2 border-blue-500 hover:bg-blue-50'
                      : 'bg-white text-slate-800 border border-blue-200 hover:border-blue-400 hover:bg-blue-50'
                }`}
              >
                <span>{mod.title}</span>
                {idx === 0 && (
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${
                      isActive
                        ? 'bg-blue-500 text-white'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {transitionPct > 0 ? `Прогноз ${transitionPct}%` : 'Топ-1'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}