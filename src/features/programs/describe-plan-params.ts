import type { PlanLoadParams } from '@/domain/programs/load-params';
import { SWIM_STROKE_LABEL, TREADMILL_MODE_LABEL } from '@/domain/programs/constants';

export function describePlanParams(params: PlanLoadParams): string {
  if (params.kind === 'strength') {
    const weight = params.weightKg === null ? 'вес не задан' : `${formatKg(params.weightKg)} кг`;
    return `${params.sets} × ${params.minReps}–${params.maxReps}, ${weight}`;
  }
  if (params.kind === 'swimming') {
    return `${params.distanceMeters} м, ${SWIM_STROKE_LABEL[params.stroke]}`;
  }
  if (params.kind === 'treadmill') {
    const parts: string[] = [TREADMILL_MODE_LABEL[params.mode]];
    if (params.durationSeconds != null) {
      parts.push(`${Math.max(1, Math.round(params.durationSeconds / 60))} мин`);
    }
    if (params.distanceMeters != null) {
      parts.push(`${formatKg(params.distanceMeters / 1000)} км`);
    }
    return parts.join(', ');
  }
  const minutes = Math.max(1, Math.round(params.durationSeconds / 60));
  return `${minutes} мин, уровень ${params.resistanceLevel}`;
}

function formatKg(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value).replace('.', ',');
}
