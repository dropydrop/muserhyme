import { normalizeWord } from "./normalize";

export const BLITZ_INITIAL_TIME_MS = 25_000;
export const BLITZ_CORRECT_BONUS_MS = 4_000;
export const BLITZ_WRONG_PENALTY_MS = 1_000;
export const BLITZ_FEEDBACK_DURATION_MS = 300;
export const BLITZ_MAX_RICHNESS = 4;

export type BlitzLevelNumber = 1 | 2 | 3 | 4;

export interface BlitzLevel {
  readonly level: BlitzLevelNumber;
  readonly minFound: number;
  readonly minRichness: number;
}

export const BLITZ_LEVELS: readonly BlitzLevel[] = [
  { level: 1, minFound: 0, minRichness: 1 },
  { level: 2, minFound: 5, minRichness: 2 },
  { level: 3, minFound: 15, minRichness: 3 },
  { level: 4, minFound: 30, minRichness: 4 },
];

export function isValidBlitzMinRichness(value: unknown): value is BlitzLevelNumber {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= BLITZ_MAX_RICHNESS
  );
}

export function getBlitzLevel(found: number): BlitzLevel {
  const safeFound = Number.isFinite(found) ? Math.max(0, Math.floor(found)) : 0;
  for (let index = BLITZ_LEVELS.length - 1; index >= 0; index -= 1) {
    const level = BLITZ_LEVELS[index];
    if (safeFound >= level.minFound) return level;
  }
  return BLITZ_LEVELS[0];
}

export function getBlitzMinRichness(found: number): number {
  return getBlitzLevel(found).minRichness;
}

export type BlitzFeedback = "correct" | "wrong" | null;

export interface BlitzSessionState {
  score: number;
  found: number;
  missed: number;
  deadline: number;
  acceptedWords: ReadonlySet<string>;
  feedback: BlitzFeedback;
  validating: boolean;
}

export function getBlitzAnswerKey(answer: string): string {
  return normalizeWord(answer)
    .replace(/[’‘]/g, "'")
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC");
}

export function createBlitzDeadline(
  now: number,
  durationMs: number = BLITZ_INITIAL_TIME_MS,
): number {
  const safeNow = Number.isFinite(now) ? now : 0;
  const safeDuration = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0;
  return safeNow + safeDuration;
}

export function getBlitzRemainingMs(deadline: number, now: number): number {
  if (!Number.isFinite(deadline) || !Number.isFinite(now)) return 0;
  return Math.max(0, deadline - now);
}

export function getBlitzRemainingSeconds(remainingMs: number): number {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / 1000);
}

export function isBlitzTimeUp(deadline: number, now: number): boolean {
  return getBlitzRemainingMs(deadline, now) <= 0;
}

export function applyBlitzTimeDelta(
  deadline: number,
  now: number,
  deltaMs: number,
): number {
  const safeNow = Number.isFinite(now) ? now : 0;
  const remaining = getBlitzRemainingMs(deadline, safeNow);
  if (remaining <= 0) return safeNow;
  const safeDelta = Number.isFinite(deltaMs) ? deltaMs : 0;
  return safeNow + Math.max(0, remaining + safeDelta);
}

export function createBlitzSession(now: number): BlitzSessionState {
  return {
    score: 0,
    found: 0,
    missed: 0,
    deadline: createBlitzDeadline(now),
    acceptedWords: new Set<string>(),
    feedback: null,
    validating: false,
  };
}

export function setBlitzValidating(
  state: BlitzSessionState,
  validating: boolean,
): BlitzSessionState {
  return { ...state, validating };
}

export function canSubmitBlitzAnswer(state: BlitzSessionState): boolean {
  return !state.validating;
}

export function canRecordBlitzAnswer(
  state: BlitzSessionState,
  now: number,
): boolean {
  return !isBlitzTimeUp(state.deadline, now);
}

export function clearBlitzFeedback(state: BlitzSessionState): BlitzSessionState {
  return { ...state, feedback: null };
}

export function isBlitzDuplicateAnswer(
  acceptedWords: ReadonlySet<string> | readonly string[],
  answer: string,
): boolean {
  const answerKey = getBlitzAnswerKey(answer);
  if (Array.isArray(acceptedWords)) {
    return (acceptedWords as readonly string[]).includes(answerKey);
  }
  return (acceptedWords as ReadonlySet<string>).has(answerKey);
}

export function recordBlitzCorrect(
  state: BlitzSessionState,
  now: number,
  richness: number,
  answer: string,
): BlitzSessionState {
  const safeRichness =
    Number.isFinite(richness) && richness > 0 ? Math.floor(richness) : 0;
  const answerKey = getBlitzAnswerKey(answer);
  const acceptedWords = state.acceptedWords.has(answerKey)
    ? state.acceptedWords
    : new Set([...state.acceptedWords, answerKey]);
  return {
    ...state,
    score: state.score + safeRichness,
    found: state.found + 1,
    deadline: applyBlitzTimeDelta(state.deadline, now, BLITZ_CORRECT_BONUS_MS),
    acceptedWords,
    feedback: "correct",
    validating: false,
  };
}

export function recordBlitzWrong(
  state: BlitzSessionState,
  now: number,
): BlitzSessionState {
  return {
    ...state,
    missed: state.missed + 1,
    deadline: applyBlitzTimeDelta(state.deadline, now, -BLITZ_WRONG_PENALTY_MS),
    feedback: "wrong",
    validating: false,
  };
}

export function recordBlitzDuplicate(state: BlitzSessionState): BlitzSessionState {
  return {
    ...state,
    feedback: "wrong",
    validating: false,
  };
}

export function resetBlitzTarget(state: BlitzSessionState): BlitzSessionState {
  return {
    ...state,
    validating: false,
  };
}

export function getBlitzFeedbackClassName(feedback: BlitzFeedback): string {
  if (feedback === "correct") {
    return "border-emerald-600 bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950/70";
  }
  if (feedback === "wrong") {
    return "border-red-700 bg-red-50 dark:border-red-400 dark:bg-red-950/70";
  }
  return "border-stone-200 bg-stone-50 dark:border-stone-800 dark:bg-stone-900/60";
}
