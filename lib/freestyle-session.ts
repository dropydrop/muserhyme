import type {
  FreestyleDraw,
  FreestyleDrawRequest,
  FreestyleWord,
} from "./freestyle";

export const FREESTYLE_INTERVAL_MS = 10_000;
export const FREESTYLE_HISTORY_LIMIT = 10;

export interface FreestyleHistoryEntry {
  id: number;
  word: FreestyleWord;
  skipped: boolean;
  pending: boolean;
}

export function createFreestyleHistoryEntry(
  id: number,
  word: FreestyleWord,
  pending: boolean = false,
): FreestyleHistoryEntry {
  return { id, word, skipped: false, pending };
}

export function getFreestyleChangeProgress(
  elapsedMs: number,
  intervalMs: number = FREESTYLE_INTERVAL_MS,
): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || intervalMs <= 0) {
    return 0;
  }
  return Math.min(1, elapsedMs / intervalMs);
}

export function shouldAdvanceFreestyle(
  elapsedMs: number,
  hasNext: boolean,
  intervalMs: number = FREESTYLE_INTERVAL_MS,
): boolean {
  return hasNext && elapsedMs >= intervalMs;
}

export function formatFreestyleClock(elapsedMs: number): string {
  const safeElapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const totalSeconds = Math.floor(safeElapsed / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function appendFreestyleHistory(
  history: readonly FreestyleHistoryEntry[],
  entry: FreestyleHistoryEntry,
  limit: number = FREESTYLE_HISTORY_LIMIT,
): FreestyleHistoryEntry[] {
  if (limit <= 0) return [];
  return [...history, entry].slice(-limit);
}

export function getNextFreestyleRequest(
  current: Pick<FreestyleDraw, "context" | "word">,
): FreestyleDrawRequest {
  if (current.context === "first") {
    return { context: "second", firstWord: current.word.word };
  }
  return { context: "first" };
}

export interface FreestyleAdvanceTransition {
  history: FreestyleHistoryEntry[];
  current: FreestyleDraw;
  request: FreestyleDrawRequest;
}

export function advanceFreestyleWord(
  history: readonly FreestyleHistoryEntry[],
  next: FreestyleDraw,
  nextHistoryId: number,
): FreestyleAdvanceTransition {
  return {
    history: history.map((entry) =>
      entry.id === nextHistoryId
        ? { ...entry, pending: false, skipped: false }
        : entry,
    ),
    current: next,
    request: getNextFreestyleRequest(next),
  };
}

export interface FreestyleSkipTransition {
  history: FreestyleHistoryEntry[];
  request: FreestyleDrawRequest;
}

export function skipFreestyleWord(
  history: readonly FreestyleHistoryEntry[],
  currentHistoryId: number | null,
  nextHistoryId: number | null = null,
): FreestyleSkipTransition {
  return {
    history: history.map((entry) => {
      if (entry.id === currentHistoryId) {
        return { ...entry, skipped: true, pending: false };
      }
      if (nextHistoryId !== null && entry.id === nextHistoryId) {
        return { ...entry, skipped: true, pending: false };
      }
      return entry;
    }),
    request: { context: "first" },
  };
}
