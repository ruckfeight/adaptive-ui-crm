export type ExperimentMode = 'static' | 'adaptive';

export interface ClickPoint {
  x: number;
  y: number;
  timestamp: number;
  mode?: ExperimentMode;
}

export interface FittsSample {
  timestamp: number;
  elementId: string;
  mode: ExperimentMode;
  distancePx: number;        // A — евклідова відстань між кліками (px)
  targetWidthPx: number;     // W — консервативна ширина цілі: min(width, height) (px)
  movementTimeMs: number;    // Операціоналізоване наближення MT (інтервал між кліками, мс)
  indexOfDifficulty: number; // ID = log2(A / W + 1)
  throughputBps: number;     // IP = ID / MT_sec (біт/с)
}

export interface TaskRunResult {
  id: string;
  taskTitle: string;
  mode: ExperimentMode;
  durationMs: number;               // T_task — час виконання завдання (мс)
  totalClicks: number;              // Загальна кількість кліків
  errorClicks: number;              // Кількість помилкових (коригувальних) кліків
  errorRate: number;                // Частка помилкових кліків (0..1)
  avgMovementTimeMs: number | null; // Середній інтервал між кліками (набл. MT, мс)
  avgThroughputBps: number | null;  // Середній IP (біт/с) або null, якщо немає замірів
  fittsSampleCount?: number;        // Кількість валідних Фіттс-замірів
  hitRatePct?: number;              // Hit Rate@K — частка переходів із панелі (%)
  mutationCount?: number;           // Кількість перебудов (мутацій) панелі за сценарій
  completedAt: string;
}

export interface ExportSusItem {
  mode: ExperimentMode;
  score: number;
  completedAt: string;
}

/**
 * Розрахунок наближених метрик закону Фіттса між двома послідовними кліками
 * (інтервал між кліками використовується як операціоналізоване наближення MT).
 */
export function calculateFittsSample(
  prev: ClickPoint,
  curr: ClickPoint,
  targetRect: DOMRect,
  elementId: string,
  mode: ExperimentMode
): FittsSample | null {
  if (prev.mode && curr.mode && prev.mode !== curr.mode) {
    return null;
  }

  const movementTimeMs = curr.timestamp - prev.timestamp;
  if (movementTimeMs < 50 || movementTimeMs > 15_000) {
    return null;
  }

  const dx = curr.x - prev.x;
  const dy = curr.y - prev.y;
  const distancePx = Math.hypot(dx, dy);

  const targetWidthPx = Math.max(Math.min(targetRect.width, targetRect.height), 1);
  const indexOfDifficulty = Math.log2(distancePx / targetWidthPx + 1);
  const movementTimeSec = movementTimeMs / 1000;
  const throughputBps = indexOfDifficulty / movementTimeSec;

  return {
    timestamp: curr.timestamp,
    elementId,
    mode,
    distancePx: Number(distancePx.toFixed(1)),
    targetWidthPx: Number(targetWidthPx.toFixed(1)),
    movementTimeMs: Number(movementTimeMs.toFixed(0)),
    indexOfDifficulty: Number(indexOfDifficulty.toFixed(3)),
    throughputBps: Number(throughputBps.toFixed(3)),
  };
}

/**
 * Розрахунок балу System Usability Scale (SUS, 0–100) за Brooke (1996).
 * Очікує масив із 10 чисел у діапазоні [1; 5].
 */
export function calculateSUS(answers: number[]): number {
  if (
    answers.length !== 10 ||
    answers.some((score) => !Number.isInteger(score) || score < 1 || score > 5)
  ) {
    return 0;
  }

  let sum = 0;
  answers.forEach((score, index) => {
    const isOddQuestion = index % 2 === 0;
    sum += isOddQuestion ? score - 1 : 5 - score;
  });

  return Number((sum * 2.5).toFixed(1));
}

export const SUS_QUESTIONS: string[] = [
  '1. Я хотіла б часто користуватися цією системою.',
  '2. Система здалася мені надмірно складною.',
  '3. Я вважаю, що системою легко користуватися.',
  '4. Мені знадобилася б допомога технічного спеціаліста для роботи з системою.',
  '5. Різні функції цієї системи добре інтегровані між собою.',
  '6. У системі занадто багато неузгодженостей.',
  '7. Більшість людей зможуть дуже швидко навчитися працювати з системою.',
  '8. Система здалася мені дуже незручною у використанні.',
  '9. Я почувалася впевнено під час роботи з системою.',
  '10. Мені довелося багато чого вивчити, перш ніж я змогла нормально працювати.',
];

function avgNullable(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function escapeCsvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  const escaped = safe.replace(/"/g, '""');
  return /[;"\r\n]/.test(escaped) ? `"${escaped}"` : escaped;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmt(val: number | null, digits = 2, suffix = ''): string {
  return val === null ? '—' : `${val.toFixed(digits)}${suffix}`;
}

/**
 * Генерація структурованого CSV для українського Excel (роздільник ";")
 */
export function exportRunsToCSV(
  runs: TaskRunResult[],
  susResults: ExportSusItem[] = []
): string {
  const staticRuns = runs.filter((r) => r.mode === 'static');
  const adaptiveRuns = runs.filter((r) => r.mode === 'adaptive');

  const avgStaticSec = avgNullable(staticRuns.map((r) => r.durationMs / 1000));
  const avgAdaptiveSec = avgNullable(adaptiveRuns.map((r) => r.durationMs / 1000));
  const speedupPct =
    avgStaticSec !== null && avgAdaptiveSec !== null && avgStaticSec > 0
      ? `${(((avgStaticSec - avgAdaptiveSec) / avgStaticSec) * 100).toFixed(1)}%`
      : '—';

  const avgStaticIP = avgNullable(
    staticRuns.map((r) => r.avgThroughputBps).filter((v): v is number => v !== null)
  );
  const avgAdaptiveIP = avgNullable(
    adaptiveRuns.map((r) => r.avgThroughputBps).filter((v): v is number => v !== null)
  );

  const avgStaticErr = avgNullable(staticRuns.map((r) => r.errorRate * 100));
  const avgAdaptiveErr = avgNullable(adaptiveRuns.map((r) => r.errorRate * 100));

  const avgStaticSus = avgNullable(
    susResults.filter((s) => s.mode === 'static').map((s) => s.score)
  );
  const avgAdaptiveSus = avgNullable(
    susResults.filter((s) => s.mode === 'adaptive').map((s) => s.score)
  );

  const lines: string[] = [
    'ЗВЕДЕНІ РЕЗУЛЬТАТИ ЕКСПЕРИМЕНТУ',
    'Показник;Статичний UI;Адаптивний Split UI;Різниця / Примітка',
    `Кількість проходжень;${staticRuns.length};${adaptiveRuns.length};—`,
    `Середній час виконання (с);${fmt(avgStaticSec)};${fmt(avgAdaptiveSec)};Прискорення: ${speedupPct}`,
    `Коефіцієнт помилок Error Rate (%);${fmt(avgStaticErr, 1)};${fmt(avgAdaptiveErr, 1)};Менше — краще`,
    `Пропускна здатність Фіттса IP (набл., біт/с);${fmt(avgStaticIP, 3)};${fmt(avgAdaptiveIP, 3)};Більше — краще`,
    `Середній бал SUS (0-100);${fmt(avgStaticSus, 1)};${fmt(avgAdaptiveSus, 1)};Шкала Джона Брука`,
    '',
    'ДЕТАЛЬНИЙ ЖУРНАЛ ПРОХОДЖЕНЬ',
    [
      'Завдання',
      'Режим',
      'Час виконання (с)',
      'Кліки',
      'Помилки',
      'Error Rate (%)',
      'Інтервал між кліками / набл. MT (мс)',
      'Фіттс IP (біт/с)',
      'Замірів Фіттса',
      'Hit Rate@5 (%)',
      'Мутацій панелі',
      'Час завершення',
    ].join(';'),
    ...runs.map((r) =>
      [
        escapeCsvField(r.taskTitle),
        r.mode === 'adaptive' ? 'Адаптивний Split UI' : 'Статичний UI',
        (r.durationMs / 1000).toFixed(2),
        r.totalClicks,
        r.errorClicks,
        (r.errorRate * 100).toFixed(1),
        fmt(r.avgMovementTimeMs, 0),
        fmt(r.avgThroughputBps, 3),
        r.fittsSampleCount ?? '—',
        r.hitRatePct !== undefined ? r.hitRatePct.toFixed(1) : '—',
        r.mutationCount !== undefined ? r.mutationCount : '—',
        escapeCsvField(r.completedAt),
      ].join(';')
    ),
  ];

  return lines.join('\n');
}

/**
 * Генерація оформленого HTML-звіту (відкривається в браузері, копіюється в Word або друкується в PDF)
 */
export function exportReportToHTML(
  runs: TaskRunResult[],
  susResults: ExportSusItem[],
  computeLatencyMs: number | null,
  domLatencyMs: number | null
): string {
  const staticRuns = runs.filter((r) => r.mode === 'static');
  const adaptiveRuns = runs.filter((r) => r.mode === 'adaptive');

  const avgStaticSec = avgNullable(staticRuns.map((r) => r.durationMs / 1000));
  const avgAdaptiveSec = avgNullable(adaptiveRuns.map((r) => r.durationMs / 1000));
  const speedupPct =
    avgStaticSec !== null && avgAdaptiveSec !== null && avgStaticSec > 0
      ? `${(((avgStaticSec - avgAdaptiveSec) / avgStaticSec) * 100).toFixed(1)}%`
      : '—';

  const avgStaticIP = avgNullable(
    staticRuns.map((r) => r.avgThroughputBps).filter((v): v is number => v !== null)
  );
  const avgAdaptiveIP = avgNullable(
    adaptiveRuns.map((r) => r.avgThroughputBps).filter((v): v is number => v !== null)
  );
  const avgStaticErr = avgNullable(staticRuns.map((r) => r.errorRate * 100));
  const avgAdaptiveErr = avgNullable(adaptiveRuns.map((r) => r.errorRate * 100));
  const avgStaticSus = avgNullable(
    susResults.filter((s) => s.mode === 'static').map((s) => s.score)
  );
  const avgAdaptiveSus = avgNullable(
    susResults.filter((s) => s.mode === 'adaptive').map((s) => s.score)
  );

  const totalFittsSamples = runs.reduce((acc, r) => acc + (r.fittsSampleCount ?? 0), 0);

  const runRows = runs
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.taskTitle)}</td>
        <td>${r.mode === 'adaptive' ? 'Адаптивний Split UI' : 'Статичний UI'}</td>
        <td>${(r.durationMs / 1000).toFixed(2)}</td>
        <td>${r.totalClicks}</td>
        <td>${r.errorClicks} (${(r.errorRate * 100).toFixed(1)}%)</td>
        <td>${fmt(r.avgThroughputBps, 2)}</td>
        <td>${r.fittsSampleCount ?? '—'}</td>
        <td>${r.hitRatePct !== undefined ? `${r.hitRatePct.toFixed(1)}%` : '—'}</td>
        <td>${r.mutationCount !== undefined ? r.mutationCount : '—'}</td>
        <td>${escapeHtml(r.completedAt)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8" />
  <title>Звіт експериментального дослідження — Adaptive Split UI</title>
  <style>
    body { font-family: "Times New Roman", serif; color: #1e293b; max-width: 960px; margin: 32px auto; padding: 0 20px; line-height: 1.5; }
    h1 { font-size: 22px; margin-bottom: 4px; }
    h2 { font-size: 16px; margin-top: 28px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
    .meta { color: #475569; font-size: 14px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
    th { background: #f1f5f9; font-weight: bold; }
    .highlight { font-weight: bold; color: #1d4ed8; }
    .note { font-size: 12px; color: #475569; margin-top: 8px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <button class="no-print" onclick="window.print()" style="float:right;padding:8px 14px;cursor:pointer;">Друк / Зберегти PDF</button>
  <h1>Звіт експериментального дослідження Adaptive Split UI</h1>
  <p class="meta">Дата формування: ${escapeHtml(new Date().toLocaleString('uk-UA'))} • Проходжень: ${runs.length} • Валідних замірів Фіттса: ${totalFittsSamples} • Оцінок SUS: ${susResults.length}</p>

  <h2>1. Порівняльна таблиця ефективності (Статичний vs Адаптивний UI)</h2>
  <table>
    <thead>
      <tr>
        <th>Метрика ефективності</th>
        <th>Статичний UI (n=${staticRuns.length})</th>
        <th>Адаптивний Split UI (n=${adaptiveRuns.length})</th>
        <th>Зміна / Статус</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Середній час виконання завдання (T<sub>task</sub>), с</td>
        <td>${fmt(avgStaticSec)}</td>
        <td class="highlight">${fmt(avgAdaptiveSec)}</td>
        <td>Прискорення: ${speedupPct}</td>
      </tr>
      <tr>
        <td>Пропускна здатність за законом Фіттса (набл. IP), біт/с</td>
        <td>${fmt(avgStaticIP)}</td>
        <td class="highlight">${fmt(avgAdaptiveIP)}</td>
        <td>Середнє індивідуальних IP</td>
      </tr>
      <tr>
        <td>Коефіцієнт помилкових кліків (Error Rate), %</td>
        <td>${fmt(avgStaticErr, 1, '%')}</td>
        <td class="highlight">${fmt(avgAdaptiveErr, 1, '%')}</td>
        <td>Менше — краще</td>
      </tr>
      <tr>
        <td>Суб'єктивна оцінка зручності (SUS), балів</td>
        <td>${fmt(avgStaticSus, 1)}</td>
        <td class="highlight">${fmt(avgAdaptiveSus, 1)}</td>
        <td>Шкала 0–100</td>
      </tr>
      <tr>
        <td>Час циклу алгоритму / оновлення кадру UI (NFR-1), мс</td>
        <td>—</td>
        <td>${computeLatencyMs ?? '—'} мс / ${domLatencyMs ?? '—'} мс</td>
        <td>Норма: &lt; 50 мс / &lt; 16 мс</td>
      </tr>
    </tbody>
  </table>
  <p class="note">Примітка: показник Фіттса IP розраховується на основі інтервалу між послідовними кліками (наближена оцінка MT) та консервативної ширини цілі W = min(width, height).</p>

  <h2>2. Детальний журнал проходжень</h2>
  <table>
    <thead>
      <tr>
        <th>Сценарій</th>
        <th>Режим</th>
        <th>Час (с)</th>
        <th>Кліки</th>
        <th>Помилки</th>
        <th>Фіттс IP</th>
        <th>Замірів</th>
        <th>Hit@5</th>
        <th>Мутації</th>
        <th>Час завершення</th>
      </tr>
    </thead>
    <tbody>
      ${runRows || '<tr><td colspan="10">Немає даних</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;
}