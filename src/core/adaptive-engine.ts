export interface EngineConfig {
  maxQuickAccessItems: number; // Розмір динамічної панелі (K), наприклад 5
  decayLambda: number;         // Коефіцієнт часового затухання (λ) за хвилину
  stepDecay: number;           // Коефіцієнт подієвого затухання (α) за кожен крок
  maxDwellMs: number;          // Верхній поріг dwell time (мс)
  weights: {
    frequency: number;         // w1
    dwell: number;             // w2
    transition: number;        // w3
  };
  sensitivityThreshold: number; // Мін. кількість дій між мутаціями (FR-5)
  hysteresisDelta: number;      // Поріг гістерезису (δ) для стабільності (NFR-3)
}

export interface ElementStats {
  frequency: number;
  dwellScore: number;
  lastUpdated: number;
}

export interface MutationPatch {
  timestamp: number;
  previousItems: string[];
  nextItems: string[];
  added: string[];
  removed: string[];
  computeLatencyMs: number; // Повний час циклу адаптації (NFR-1: < 50 мс)
  previousActionsSinceMutation?: number;
}

export interface RelevanceBreakdown {
  id: string;
  totalScore: number;
  normFrequency: number;
  normDwell: number;
  transitionProb: number;
}

export interface EngineSnapshot {
  stats: Array<[string, ElementStats]>;
  transitions: Array<[string, Array<[string, { value: number; updated: number }]>]>;
  currentElementId: string | null;
  activeQuickAccess: string[];
  actionsSinceMutation: number;
  historyStack?: MutationPatch[];
}

export const DEFAULT_CONFIG: EngineConfig = {
  maxQuickAccessItems: 5,
  decayLambda: 0.05,
  stepDecay: 0.85,
  maxDwellMs: 30_000,
  weights: { frequency: 0.4, dwell: 0.2, transition: 0.4 },
  sensitivityThreshold: 2,
  hysteresisDelta: 0.06,
};

function sanitizeConfig(config: EngineConfig): EngineConfig {
  const w1 = Math.max(0, Number.isFinite(config.weights.frequency) ? config.weights.frequency : 0);
  const w2 = Math.max(0, Number.isFinite(config.weights.dwell) ? config.weights.dwell : 0);
  const w3 = Math.max(0, Number.isFinite(config.weights.transition) ? config.weights.transition : 0);
  const weightSum = w1 + w2 + w3;

  const normalizedWeights =
    weightSum > 0
      ? { frequency: w1 / weightSum, dwell: w2 / weightSum, transition: w3 / weightSum }
      : { ...DEFAULT_CONFIG.weights };

  return {
    maxQuickAccessItems: Math.max(1, Math.round(config.maxQuickAccessItems)),
    decayLambda: Math.max(0, config.decayLambda),
    stepDecay: Math.min(1, Math.max(0.1, config.stepDecay)),
    maxDwellMs: Math.max(1000, config.maxDwellMs),
    weights: normalizedWeights,
    sensitivityThreshold: Math.max(1, Math.round(config.sensitivityThreshold)),
    hysteresisDelta: Math.min(1, Math.max(0, config.hysteresisDelta)),
  };
}

export class AdaptiveUIEngine {
  private elementIds: string[];
  private config: EngineConfig;
  private stats: Map<string, ElementStats> = new Map();
  private transitionMatrix: Map<string, Map<string, { value: number; updated: number }>> = new Map();

  private currentElementId: string | null = null;
  private activeQuickAccess: string[] = [];
  private historyStack: MutationPatch[] = [];
  private actionsSinceMutation = 0;

  constructor(elementIds: string[], config: Partial<EngineConfig> = {}) {
    this.elementIds = elementIds;
    this.config = sanitizeConfig({
      ...DEFAULT_CONFIG,
      ...config,
      weights: { ...DEFAULT_CONFIG.weights, ...(config.weights ?? {}) },
    });
    this.initState();
  }

  private initState(): void {
    this.stats.clear();
    this.transitionMatrix.clear();

    for (const id of this.elementIds) {
      this.stats.set(id, { frequency: 0, dwellScore: 0, lastUpdated: 0 });
      this.transitionMatrix.set(id, new Map());
    }
    this.activeQuickAccess = [];
    this.historyStack = [];
    this.currentElementId = null;
    this.actionsSinceMutation = 0;
  }

  private decay(value: number, lastTimestamp: number, now: number): number {
    if (lastTimestamp === 0 || value === 0) return value;
    const deltaMinutes = Math.max(0, (now - lastTimestamp) / 60_000);
    return value * Math.exp(-this.config.decayLambda * deltaMinutes);
  }

  /**
   * Реєстрація активного переходу до elementId.
   * previousDwellTimeMs — час, проведений у попередньому модулі (currentElementId).
   */
  public recordInteraction(elementId: string, previousDwellTimeMs = 0): MutationPatch | null {
    if (!this.stats.has(elementId)) return null;
    const t0 = performance.now();
    const now = Date.now();

    // 1. Комбіноване часово-подієве затухання для всіх елементів із ненульовою статистикою
    for (const [id, stat] of this.stats.entries()) {
      if (stat.frequency === 0 && stat.dwellScore === 0) continue;
      const decayedFreq =
        this.decay(stat.frequency, stat.lastUpdated, now) * this.config.stepDecay;
      const decayedDwell =
        this.decay(stat.dwellScore, stat.lastUpdated, now) * this.config.stepDecay;

      this.stats.set(id, {
        frequency: decayedFreq,
        dwellScore: decayedDwell,
        lastUpdated: now,
      });
    }

    // 2. Зараховуємо dwell time попередньому модулю
    if (this.currentElementId && this.stats.has(this.currentElementId) && previousDwellTimeMs > 0) {
      const prevStat = this.stats.get(this.currentElementId)!;
      const normalizedDwell = Math.min(
        Math.max(0, previousDwellTimeMs) / this.config.maxDwellMs,
        1
      );
      this.stats.set(this.currentElementId, {
        frequency: prevStat.frequency,
        dwellScore: prevStat.dwellScore + normalizedDwell,
        lastUpdated: now,
      });
    }

    // 3. Збільшуємо частоту для нового обраного модуля
    const targetStat = this.stats.get(elementId)!;
    this.stats.set(elementId, {
      frequency: targetStat.frequency + 1,
      dwellScore: targetStat.dwellScore,
      lastUpdated: now,
    });

    // 4. Оновлення матриці переходів M[prev][curr] із часовим затуханням (FR-2)
    if (this.currentElementId && this.currentElementId !== elementId) {
      const row = this.transitionMatrix.get(this.currentElementId)!;
      const cell = row.get(elementId);
      const decayedTransition = cell ? this.decay(cell.value, cell.updated, now) : 0;
      row.set(elementId, { value: decayedTransition + 1, updated: now });
    }

    this.currentElementId = elementId;
    this.actionsSinceMutation += 1;

    // 5. Перевірка порогу чутливості (FR-5)
    if (this.actionsSinceMutation < this.config.sensitivityThreshold) {
      return null;
    }

    return this.evaluateMutation(now, t0);
  }

  /**
   * Фіксація пасивної уваги (hover / focus-blur >= 300 мс) для вимоги FR-1.
   */
  public recordAttentionSignal(elementId: string, durationMs: number): void {
    if (!this.stats.has(elementId) || durationMs < 300) return;

    const now = Date.now();
    const currentStat = this.stats.get(elementId)!;
    const decayedFreq = this.decay(currentStat.frequency, currentStat.lastUpdated, now);
    const decayedDwell = this.decay(currentStat.dwellScore, currentStat.lastUpdated, now);
    const attentionBoost = Math.min(durationMs / this.config.maxDwellMs, 0.4);

    this.stats.set(elementId, {
      frequency: decayedFreq,
      dwellScore: decayedDwell + attentionBoost,
      lastUpdated: now,
    });
  }

  public computeRelevance(now = Date.now()): RelevanceBreakdown[] {
    const decayedStats = this.elementIds.map((id) => {
      const s = this.stats.get(id)!;
      return {
        id,
        freq: this.decay(s.frequency, s.lastUpdated, now),
        dwell: this.decay(s.dwellScore, s.lastUpdated, now),
      };
    });

    const maxFreq = Math.max(...decayedStats.map((s) => s.freq), 1e-6);
    const maxDwell = Math.max(...decayedStats.map((s) => s.dwell), 1e-6);

    const transitionWeights = new Map<string, number>();
    let rowSum = 0;

    if (this.currentElementId) {
      const row = this.transitionMatrix.get(this.currentElementId);
      if (row) {
        row.forEach((cell, targetId) => {
          const val = this.decay(cell.value, cell.updated, now);
          transitionWeights.set(targetId, val);
          rowSum += val;
        });
      }
    }

    const { frequency: w1, dwell: w2, transition: w3 } = this.config.weights;

    return decayedStats
      .map(({ id, freq, dwell }) => {
        const normFrequency = freq / maxFreq;
        const normDwell = dwell / maxDwell;
        const transitionProb = rowSum > 0 ? (transitionWeights.get(id) ?? 0) / rowSum : 0;
        const totalScore = w1 * normFrequency + w2 * normDwell + w3 * transitionProb;

        return { id, totalScore, normFrequency, normDwell, transitionProb };
      })
      .sort((a, b) => b.totalScore - a.totalScore || a.id.localeCompare(b.id));
  }

  private evaluateMutation(now: number, startPerfMs: number): MutationPatch | null {
    const ranked = this.computeRelevance(now).filter((item) => item.totalScore > 0);
    const scoreMap = new Map(ranked.map((r) => [r.id, r.totalScore]));

    const nextItems = [...this.activeQuickAccess];

    // Фаза 1: початкове заповнення панелі до K елементів
    for (const candidate of ranked) {
      if (nextItems.length >= this.config.maxQuickAccessItems) break;
      if (!nextItems.includes(candidate.id)) {
        nextItems.push(candidate.id);
      }
    }

    // Фаза 2: точкова заміна з перевіркою гістерезису δ (NFR-3)
    for (const candidate of ranked.slice(0, this.config.maxQuickAccessItems)) {
      if (nextItems.includes(candidate.id)) continue;

      let weakestIndex = -1;
      let weakestScore = Infinity;

      nextItems.forEach((id, idx) => {
        const s = scoreMap.get(id) ?? 0;
        if (s < weakestScore) {
          weakestScore = s;
          weakestIndex = idx;
        }
      });

      if (weakestIndex !== -1 && candidate.totalScore > weakestScore + this.config.hysteresisDelta) {
        nextItems[weakestIndex] = candidate.id;
      }
    }

    const added = nextItems.filter((id) => !this.activeQuickAccess.includes(id));
    const removed = this.activeQuickAccess.filter((id) => !nextItems.includes(id));
    const computeLatencyMs = Number((performance.now() - startPerfMs).toFixed(3));

    if (added.length === 0 && removed.length === 0) {
      return null;
    }

    const patch: MutationPatch = {
      timestamp: now,
      previousItems: [...this.activeQuickAccess],
      nextItems,
      added,
      removed,
      computeLatencyMs,
      previousActionsSinceMutation: this.actionsSinceMutation,
    };

    this.activeQuickAccess = nextItems;
    this.historyStack.push(patch);
    this.actionsSinceMutation = 0;

    return patch;
  }

  public rollback(): string[] {
    const lastPatch = this.historyStack.pop();
    if (lastPatch) {
      this.activeQuickAccess = [...lastPatch.previousItems];
      this.actionsSinceMutation = lastPatch.previousActionsSinceMutation ?? 0;
    }
    return this.activeQuickAccess;
  }

  public reset(): void {
    this.initState();
  }

  public updateConfig(partial: Partial<EngineConfig>): void {
    this.config = sanitizeConfig({
      ...this.config,
      ...partial,
      weights: { ...this.config.weights, ...(partial.weights ?? {}) },
    });
  }

  public getConfig(): EngineConfig {
    return { ...this.config, weights: { ...this.config.weights } };
  }

  public getCurrentElementId(): string | null {
    return this.currentElementId;
  }

  public getQuickAccessItems(): string[] {
    return [...this.activeQuickAccess];
  }

  public getTransitionMatrixSnapshot(): Record<string, Record<string, number>> {
    const now = Date.now();
    const snapshot: Record<string, Record<string, number>> = {};
    this.transitionMatrix.forEach((row, fromId) => {
      snapshot[fromId] = {};
      row.forEach((cell, toId) => {
        const val = Number(this.decay(cell.value, cell.updated, now).toFixed(2));
        if (val > 0.01) snapshot[fromId][toId] = val;
      });
    });
    return snapshot;
  }

  public exportState(): EngineSnapshot {
    const transitions: EngineSnapshot['transitions'] = [];
    this.transitionMatrix.forEach((row, fromId) => {
      transitions.push([fromId, Array.from(row.entries())]);
    });

    return {
      stats: Array.from(this.stats.entries()),
      transitions,
      currentElementId: this.currentElementId,
      activeQuickAccess: [...this.activeQuickAccess],
      actionsSinceMutation: this.actionsSinceMutation,
      historyStack: this.historyStack.slice(-20),
    };
  }

  public importState(snapshot: EngineSnapshot): void {
    this.initState();
    snapshot.stats.forEach(([id, stat]) => {
      if (this.stats.has(id)) this.stats.set(id, stat);
    });
    snapshot.transitions.forEach(([fromId, entries]) => {
      const row = this.transitionMatrix.get(fromId);
      if (row) {
        entries.forEach(([toId, cell]) => row.set(toId, cell));
      }
    });
    this.currentElementId = snapshot.currentElementId;
    this.activeQuickAccess = snapshot.activeQuickAccess.filter((id) =>
      this.stats.has(id)
    );
    this.actionsSinceMutation = snapshot.actionsSinceMutation ?? 0;
    this.historyStack = Array.isArray(snapshot.historyStack)
      ? snapshot.historyStack
      : [];
  }
}