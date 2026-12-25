// Shared by ranking and storage so alternating libraries survives a reload.
// Leave room for a full pass through both directories plus personal sources.
export const SUGGESTION_HISTORY_LIMIT = 512;
export const SUGGESTION_HISTORY_AGE_MS = 7 * 24 * 60 * 60 * 1000;
