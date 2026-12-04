import type { SQLiteDatabase } from 'expo-sqlite';

export async function assertProgramVersionIsDraft(
  db: SQLiteDatabase,
  programVersionId: string,
): Promise<void> {
  const row = await db.getFirstAsync<{ status: string }>(
    'SELECT status FROM program_versions WHERE id = ? LIMIT 1',
    programVersionId,
  );

  if (!row) {
    throw new Error('Версия программы не найдена.');
  }

  if (row.status !== 'draft') {
    throw new Error(
      'Опубликованную версию изменять нельзя. Создайте новую версию и сохраните изменения в неё.',
    );
  }
}
