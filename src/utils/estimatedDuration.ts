export const MAX_ESTIMATED_MINUTES = 525600;

export function updateEstimatedHours(currentMinutes: number, hours: number) {
  const minutePart = currentMinutes % 60;
  return Math.max(5, Math.min(MAX_ESTIMATED_MINUTES, hours * 60 + minutePart));
}

export function updateEstimatedMinutes(currentMinutes: number, minutes: number) {
  const hourPart = Math.floor(currentMinutes / 60);
  return Math.max(5, Math.min(MAX_ESTIMATED_MINUTES, hourPart * 60 + minutes));
}

export function sumSubtaskMinutes(subtasks?: Array<{ durationMinutes?: number }>): number | undefined {
  if (!subtasks?.length) return undefined;
  // A partial sum would silently replace a larger parent estimate and hide unestimated work.
  if (subtasks.some(item => !Number.isFinite(item.durationMinutes) || (item.durationMinutes ?? 0) <= 0)) return undefined;
  return subtasks.reduce((total, item) => total + Math.round(item.durationMinutes!), 0);
}
