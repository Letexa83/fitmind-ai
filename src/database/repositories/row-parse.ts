export function parseJsonValue(raw: string, label: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new Error(
      `Запись «${label}» в базе повреждена или несовместима с этой версией приложения.`,
    );
  }
}

export function parseStoredRow<T>(
  schema: { parse: (value: unknown) => T },
  value: unknown,
  label: string,
): T {
  try {
    return schema.parse(value);
  } catch {
    throw new Error(
      `Запись «${label}» в базе повреждена или несовместима с этой версией приложения.`,
    );
  }
}

export function toDbFlag(value: boolean): number {
  return value ? 1 : 0;
}
