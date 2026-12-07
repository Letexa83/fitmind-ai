import type { SQLiteDatabase } from 'expo-sqlite';

import { insertEquipment, updateEquipment } from '@/database/repositories/equipment-repository';
import { equipmentSchema, type Equipment } from '@/domain/equipment/schemas';
import { parseDecimalInput } from '@/utils/number-input';
import { createId } from '@/utils/id';
import { nowIsoUtc } from '@/utils/datetime';

export type EquipmentDraft = {
  name: string;
  manufacturer: string;
  model: string;
  gymName: string;
  locationLabel: string;
  seatPosition: string;
  backrestPosition: string;
  handleSettings: string;
  weightMinKg: string;
  weightMaxKg: string;
  weightStepKg: string;
  availableWeightsKg: string;
  comments: string;
  isArchived: boolean;
};

export function createEmptyEquipmentDraft(): EquipmentDraft {
  return {
    name: '',
    manufacturer: '',
    model: '',
    gymName: '',
    locationLabel: '',
    seatPosition: '',
    backrestPosition: '',
    handleSettings: '',
    weightMinKg: '',
    weightMaxKg: '',
    weightStepKg: '',
    availableWeightsKg: '',
    comments: '',
    isArchived: false,
  };
}

export function equipmentToDraft(equipment: Equipment): EquipmentDraft {
  return {
    name: equipment.name,
    manufacturer: equipment.manufacturer ?? '',
    model: equipment.model ?? '',
    gymName: equipment.gymName ?? '',
    locationLabel: equipment.locationLabel ?? '',
    seatPosition: equipment.seatPosition ?? '',
    backrestPosition: equipment.backrestPosition ?? '',
    handleSettings: equipment.handleSettings ?? '',
    weightMinKg: formatOptionalNumber(equipment.weightMinKg),
    weightMaxKg: formatOptionalNumber(equipment.weightMaxKg),
    weightStepKg: formatOptionalNumber(equipment.weightStepKg),
    availableWeightsKg: equipment.availableWeightsKg.map((weight) => formatOptionalNumber(weight)).join(', '),
    comments: equipment.comments ?? '',
    isArchived: equipment.isArchived,
  };
}

export async function saveEquipmentDraft(
  db: SQLiteDatabase,
  draft: EquipmentDraft,
  existing: Equipment | null,
): Promise<Equipment> {
  const equipment = equipmentFromDraft(draft, existing);
  if (existing) {
    return updateEquipment(db, equipment);
  }
  return insertEquipment(db, equipment);
}

export function equipmentFromDraft(draft: EquipmentDraft, existing: Equipment | null): Equipment {
  const name = draft.name.trim();
  if (name.length === 0) {
    throw new Error('Укажите название тренажёра.');
  }
  const now = nowIsoUtc();
  return equipmentSchema.parse({
    id: existing?.id ?? createId(),
    catalogKey: existing?.catalogKey ?? null,
    name,
    manufacturer: emptyToNull(draft.manufacturer),
    model: emptyToNull(draft.model),
    gymName: emptyToNull(draft.gymName),
    locationLabel: emptyToNull(draft.locationLabel),
    seatPosition: emptyToNull(draft.seatPosition),
    backrestPosition: emptyToNull(draft.backrestPosition),
    handleSettings: emptyToNull(draft.handleSettings),
    weightMinKg: parseOptionalKg(draft.weightMinKg, 'Вес от'),
    weightMaxKg: parseOptionalKg(draft.weightMaxKg, 'Вес до'),
    weightStepKg: parseOptionalStep(draft.weightStepKg),
    availableWeightsKg: parseWeightList(draft.availableWeightsKg),
    comments: emptyToNull(draft.comments),
    isArchived: draft.isArchived,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });
}

function emptyToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function formatOptionalNumber(value: number | null): string {
  if (value === null) {
    return '';
  }
  return String(value).replace('.', ',');
}

function parseOptionalKg(value: string, label: string): number | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = parseDecimalInput(trimmed);
  if (parsed === null || parsed < 0 || parsed > 1000) {
    throw new Error(`${label}: число от 0 до 1000.`);
  }
  return parsed;
}

function parseOptionalStep(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const parsed = parseDecimalInput(trimmed);
  if (parsed === null || parsed <= 0 || parsed > 100) {
    throw new Error('Шаг веса: положительное число до 100.');
  }
  return parsed;
}

function parseWeightList(value: string): number[] {
  const parts = value
    .split(/[,;]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  return parts.map((part) => {
    const parsed = parseDecimalInput(part);
    if (parsed === null || parsed <= 0 || parsed > 1000) {
      throw new Error('Доступные веса: положительные числа через запятую.');
    }
    return parsed;
  });
}
