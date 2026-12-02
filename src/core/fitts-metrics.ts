export type ExperimentMode = 'static' | 'adaptive';

export interface ClickPoint {
  x: number;
  y: number;
  timestamp: number;
}

export interface FittsSample {
  timestamp: number;
  elementId: string;
  mode: ExperimentMode;
  distancePx: number;       // A — відстань руху курсора (px)
  targetWidthPx: number;    // W — ефективний розмір цілі (px)
  movementTimeMs: number;   // MT — час переміщення (мс)
  indexOfDifficulty: number; // ID = log2(A / W + 1)
  throughputBps: number;    // IP = ID / MT (біт/с)
}

export interface TaskRunResult {
  id: string;
  taskTitle: string;
  mode: ExperimentMode;
  durationMs: number;        // T_task — час виконання завдання (мс)
  totalClicks: number;       // Загальна кількість кліків
  errorClicks: number;       // Кількість помилкових (зайвих) кліків
  errorRate: number;         // Частка помилок (0..1)
  avgMovementTimeMs: number; // Середній MT
  avgThroughputBps: number;  // Середній IP (біт/с)
  hitRatePct?: number;       // Hit Rate@K — частка переходів, де модуль уже був на панелі (%)
  mutationCount?: number;    // Кількість перебудов (мутацій) панелі за сценарій
  completedAt: string;
}

/**
 * Розрахунок метрик закону Фіттса між попереднім та поточним кліком
 */
export function calculateFittsSample(
  prev: ClickPoint,
  curr: ClickPoint,
  targetRect: DOMRect,
  elementId: string,
  mode: ExperimentMode
): FittsSample | null {
  const movementTimeMs = curr.timestamp - prev.timestamp;
  // Відсікаємо занадто довгі паузи (> 15 с) або миттєві подвійні кліки (< 50 мс)
  if (movementTimeMs < 50 || movementTimeMs > 15_000) {
    return null;
  }

  const dx = curr.x - prev.x;
  const dy = curr.y - prev.y;
  const distancePx = Math.hypot(dx, dy);

  // Беремо меншу сторону кнопки як консервативну ширину цілі (W)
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
 * Розрахунок балу System Usability Scale (SUS, 0–100) за Brooke (1996)
 * answers: масив із 10 чисел від 1 до 5
 */
export function calculateSUS(answers: number[]): number {
  if (answers.length !== 10) return 0;

  let sum = 0;
  answers.forEach((score, index) => {
    const isOddQuestion = index % 2 === 0; // Питання 1, 3, 5, 7, 9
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
  '7. Більшість людей зможуть дуже швидко навчитися працювати з цією системою.',
  '8. Система здалася мені дуже незручною у використанні.',
  '9. Я почувалася впевнено під час роботи з системою.',
  '10. Мені довелося багато чого вивчити, перш ніж я змогла нормально працювати.',
];

/**
 * Генерація CSV-рядка для експорту результатів експерименту в Excel / Word
 */
export interface ExportSusItem {
  mode: ExperimentMode;
  score: number;
  completedAt: string;
}

function avg(nums: number[]): number {
  return nums.length === 0 ? 0 : nums.reduce((a, b) => a + b, 0) / nums.length;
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

  const avgStaticSec = avg(staticRuns.map((r) => r.durationMs / 1000));
  const avgAdaptiveSec = avg(adaptiveRuns.map((r) => r.durationMs / 1000));
  const speedupPct =
    avgStaticSec > 0 && avgAdaptiveSec > 0
      ? (((avgStaticSec - avgAdaptiveSec) / avgStaticSec) * 100).toFixed(1)
      : '—';

  const avgStaticIP = avg(staticRuns.map((r) => r.avgThroughputBps));
  const avgAdaptiveIP = avg(adaptiveRuns.map((r) => r.avgThroughputBps));

  const avgStaticSus = avg(
    susResults.filter((s) => s.mode === 'static').map((s) => s.score)
  );
  const avgAdaptiveSus = avg(
    susResults.filter((s) => s.mode === 'adaptive').map((s) => s.score)
  );

  const lines: string[] = [
    'ЗВЕДЕНІ РЕЗУЛЬТАТИ ЕКСПЕРИМЕНТУ',
    'Показник;Статичний UI;Адаптивний Split UI;Різниця / Примітка',
    `Кількість проходжень;${staticRuns.length};${adaptiveRuns.length};—`,
    `Середній час виконання (с);${avgStaticSec.toFixed(2)};${avgAdaptiveSec.toFixed(2)};Прискорення: ${speedupPct}%`,
    `Пропускна здатність Фіттса IP (біт/с);${avgStaticIP.toFixed(3)};${avgAdaptiveIP.toFixed(3)};Більше — краще`,
    `Середній бал SUS (0-100);${avgStaticSus > 0 ? avgStaticSus.toFixed(1) : '—'};${avgAdaptiveSus > 0 ? avgAdaptiveSus.toFixed(1) : '—'};Шкала Джона Брука`,
    '',
    'ДЕТАЛЬНИЙ ЖУРНАЛ ПРОХОДЖЕНЬ',
    [
      'Завдання',
      'Режим',
      'Час виконання (с)',
      'Кліки',
      'Помилки',
      'Error Rate (%)',
      'Середній MT (мс)',
      'Фіттс IP (біт/с)',
      'Hit Rate@5 (%)',
      'Мутацій панелі',
      'Час завершення',
    ].join(';'),
    ...runs.map((r) =>
      [
        `"${r.taskTitle}"`,
        r.mode === 'adaptive' ? 'Адаптивний Split UI' : 'Статичний UI',
        (r.durationMs / 1000).toFixed(2),
        r.totalClicks,
        r.errorClicks,
        (r.errorRate * 100).toFixed(1),
        r.avgMovementTimeMs.toFixed(0),
        r.avgThroughputBps.toFixed(3),
        r.hitRatePct !== undefined ? r.hitRatePct.toFixed(1) : '—',
        r.mutationCount !== undefined ? r.mutationCount : '—',
        r.completedAt,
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

  const avgStaticSec = avg(staticRuns.map((r) => r.durationMs / 1000));
  const avgAdaptiveSec = avg(adaptiveRuns.map((r) => r.durationMs / 1000));
  const speedupPct =
    avgStaticSec > 0 && avgAdaptiveSec > 0
      ? (((avgStaticSec - avgAdaptiveSec) / avgStaticSec) * 100).toFixed(1)
      : '—';

  const avgStaticIP = avg(staticRuns.map((r) => r.avgThroughputBps));
  const avgAdaptiveIP = avg(adaptiveRuns.map((r) => r.avgThroughputBps));
  const avgStaticErr = avg(staticRuns.map((r) => r.errorRate * 100));
  const avgAdaptiveErr = avg(adaptiveRuns.map((r) => r.errorRate * 100));
  const avgStaticSus = avg(
    susResults.filter((s) => s.mode === 'static').map((s) => s.score)
  );
  const avgAdaptiveSus = avg(
    susResults.filter((s) => s.mode === 'adaptive').map((s) => s.score)
  );

  const runRows = runs
    .map(
      (r) => `
      <tr>
        <td>${r.taskTitle}</td>
        <td>${r.mode === 'adaptive' ? 'Адаптивний Split UI' : 'Статичний UI'}</td>
        <td>${(r.durationMs / 1000).toFixed(2)}</td>
        <td>${r.totalClicks}</td>
        <td>${r.errorClicks} (${(r.errorRate * 100).toFixed(1)}%)</td>
        <td>${r.avgThroughputBps.toFixed(2)}</td>
        <td>${r.hitRatePct !== undefined ? r.hitRatePct.toFixed(1) + '%' : '—'}</td>
        <td>${r.mutationCount !== undefined ? r.mutationCount : '—'}</td>
        <td>${r.completedAt}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="uk">
<head>
  <meta charset="UTF-8" />
  <title>Звіт експериментального дослідження — Adaptive Split UI</title>
  <style>
    body { font-family: "Times New Roman", serif; color: #1e293b; max-width: 900px; margin: 32px auto; padding: 0 20px; line-height: 1.5; }
    h1 { font-size: 22px; margin-bottom: 4px; }
    h2 { font-size: 16px; margin-top: 28px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
    .meta { color: #475569; font-size: 14px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 14px; }
    th, td { border: 1px solid #94a3b8; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: bold; }
    .highlight { font-weight: bold; color: #1d4ed8; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <button class="no-print" onclick="window.print()" style="float:right;padding:8px 14px;cursor:pointer;">Друк / Зберегти PDF</button>
  <h1>Звіт експериментального дослідження Adaptive Split UI</h1>
  <p class="meta">Дата формування: ${new Date().toLocaleString('uk-UA')} • Проходжень: ${runs.length} • Оцінок SUS: ${susResults.length}</p>

  <h2>1. Порівняльна таблиця ефективності (Статичний vs Адаптивний UI)</h2>
  <table>
    <thead>
      <tr>
        <th>Метрика ефективності</th>
        <th>Статичний UI</th>
        <th>Адаптивний Split UI</th>
        <th>Зміна / Статус</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Середній час виконання завдання (T<sub>task</sub>), с</td>
        <td>${avgStaticSec.toFixed(2)}</td>
        <td class="highlight">${avgAdaptiveSec.toFixed(2)}</td>
        <td>Прискорення: ${speedupPct}%</td>
      </tr>
      <tr>
        <td>Пропускна здатність за законом Фіттса (IP), біт/с</td>
        <td>${avgStaticIP.toFixed(2)}</td>
        <td class="highlight">${avgAdaptiveIP.toFixed(2)}</td>
        <td>Більше — краще</td>
      </tr>
      <tr>
        <td>Коефіцієнт помилок (Error Rate), %</td>
        <td>${avgStaticErr.toFixed(1)}%</td>
        <td class="highlight">${avgAdaptiveErr.toFixed(1)}%</td>
        <td>Менше — краще</td>
      </tr>
      <tr>
        <td>Суб'єктивна оцінка зручності (SUS), балів</td>
        <td>${avgStaticSus > 0 ? avgStaticSus.toFixed(1) : '—'}</td>
        <td class="highlight">${avgAdaptiveSus > 0 ? avgAdaptiveSus.toFixed(1) : '—'}</td>
        <td>Шкала 0–100</td>
      </tr>
      <tr>
        <td>Швидкодія ядра / мутація DOM (NFR-1), мс</td>
        <td>—</td>
        <td>${computeLatencyMs ?? '—'} мс / ${domLatencyMs ?? '—'} мс</td>
        <td>Норма: &lt; 50 мс / &lt; 16 мс</td>
      </tr>
    </tbody>
  </table>

  <h2>2. Детальний журнал проходжень</h2>
  <table>
    <thead>
      <tr>
        <th>Сценарій</th>
        <th>Режим</th>
        <th>Час (с)</th>
        <th>Кліки</th>
        <th>Помилки</th>
        <th>Фіттс IP (біт/с)</th>
        <th>Hit@5 (%)</th><th>Мутації</th>
        <th>Час завершення</th>
      </tr>
    </thead>
    <tbody>
      ${runRows || '<tr><td colspan="7">Немає даних</td></tr>'}
    </tbody>
  </table>
</body>
</html>`;
}