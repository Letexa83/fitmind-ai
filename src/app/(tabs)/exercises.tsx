import { Redirect } from 'expo-router';

/** Справочник упражнений перенесён в Настройки → Справочники. */
export default function ExercisesTabRedirect() {
  return <Redirect href="/directories/exercises" />;
}
