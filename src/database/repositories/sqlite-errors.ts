export function isSqliteConstraintError(error: unknown): boolean {
  return error instanceof Error && /constraint failed/i.test(error.message);
}

export function rethrowConstraint(error: unknown, message: string): never {
  if (isSqliteConstraintError(error)) {
    throw new Error(message);
  }
  throw error;
}
