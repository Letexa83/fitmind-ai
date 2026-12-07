This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
# FitMind AI — инструкции для AI-агентов

## О проекте

FitMind AI — персональное Android-приложение для учёта силовых и кардиотренировок, анализа прогресса и корректировки тренировочной программы через DeepSeek API.

Полное техническое задание находится в SPEC.md.

## Владелец проекта

Владелец проекта не является профессиональным разработчиком и впервые использует вайбкодинг.

Объясняй действия простым русским языком. Если от пользователя требуется выполнить действие самостоятельно, предоставляй пошаговую инструкцию.

## Технологический стек

- React Native.
- Expo.
- TypeScript strict.
- Expo Router.
- React Native Paper.
- SQLite.
- Zustand.
- Zod.
- DeepSeek API.

Используй стабильные версии библиотек, совместимые с установленным Expo SDK.

## Правила разработки

1. Перед выполнением любой задачи изучай SPEC.md и актуальное состояние проекта.
2. Выполняй только текущую согласованную задачу.
3. Перед существенными изменениями предоставляй краткий план.
4. Не добавляй функциональность, которую пользователь не запрашивал.
5. Не изменяй технологический стек без согласования.
6. Разделяй интерфейс, бизнес-логику и доступ к данным.
7. Основной функционал должен работать без интернета.
8. Не используй реальные API-ключи в коде, логах или документации.
9. Не удаляй пользовательские данные.
10. Не изменяй файлы за пределами проекта.
11. Не выполняй разрушительные команды без отдельного подтверждения.
12. Не меняй системные настройки компьютера без разрешения.
13. Не исправляй ошибки путём отключения TypeScript-проверок или тестов.
14. Все пользовательские тексты должны быть на русском языке.
15. После каждой завершённой задачи проверяй работоспособность приложения.

## Контроль качества

После каждого этапа:

- Выполни проверку TypeScript.
- Выполни линтер, если он настроен.
- Запусти доступные тесты.
- Проверь совместимость зависимостей.
- Обнови документацию проекта.
- Опиши выполненные изменения.
- Предоставь инструкцию ручной проверки на Android.

Не утверждай, что приложение работает, если проверки фактически не выполнялись.

## Документация

Поддерживай актуальность следующих файлов:

- SPEC.md — требования к продукту (`spec.md` в корне).
- AGENTS.md — постоянные инструкции.
- README.md — инструкции по запуску.
- ARCHITECTURE.md — техническая архитектура.
- ROADMAP.md — этапы разработки.
- CHANGELOG.md — история изменений.
- CONTEXT.md — текущий контекст для продолжения на другом ПК/агенте.
- DECISIONS.md — значимые архитектурные и продуктовые решения.

### Инварианты календаря (этап 3.3+)

- Не создавать `planning_cycles` из maintenance / focus / activate / ensureFixedHorizon без явного подтверждения пользователя.
- Для `listScheduledWorkouts` всегда передавать `queryMode`; UI — WORKING, генерация ключей — учитывать EXCLUDED.
- Режим continue: без наложений; проверка в транзакции apply.
- Не предлагать wipe Expo Go / удаление БД как способ починить календарь.
- Вкладки: Сегодня / План / Календарь / Прогресс / ИИ-тренер; справочники только из Настроек; не возвращать «Базу» в tab bar.

### Правила сессии

1. В начале новой сессии изучай CONTEXT.md и DECISIONS.md вместе со SPEC и актуальным кодом.
2. Сопоставляй документацию с фактическим исходным кодом и Git; при расхождении правь документацию или явно фиксируй долг.
3. После завершения каждой задачи обновляй CONTEXT.md.
4. После принятия архитектурного решения обновляй DECISIONS.md.
5. Фиксируй незавершённые задачи и известные ограничения в CONTEXT.md.
6. Не начинай новый этап ROADMAP без подтверждения владельца.
7. Обеспечивай возможность продолжения разработки на другом компьютере или с другим ИИ-агентом (документы + отсутствие секретов в репозитории).

## Формат отчёта после выполнения задачи

1. Что сделано.
2. Какие файлы созданы или изменены.
3. Какие проверки выполнены.
4. Какие ошибки или ограничения остались.
5. Что пользователь должен проверить на телефоне.
6. Предложение следующего этапа.

Не переходи к следующему этапу без подтверждения пользователя.