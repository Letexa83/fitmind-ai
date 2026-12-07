/** Формат ЧЧ:ММ:СС или ММ:СС для продолжительности тренировки. */
export function formatDurationHms(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function elapsedSecondsSince(isoStartedAt: string, nowMs = Date.now()): number {
  const started = Date.parse(isoStartedAt);
  if (!Number.isFinite(started)) {
    return 0;
  }
  return Math.max(0, Math.floor((nowMs - started) / 1000));
}
