# FitMind AI app development
_Exported on 12/7/2026 at 10:09:38 GMT+3 from Grok Build (3.32.25)_

---

**User**

Мы начинаем разработку приложения FitMind AI.

Я впервые занимаюсь вайбкодингом и не являюсь профессиональным программистом.

Изучи файлы SPEC.md и AGENTS.md, а также текущую структуру проекта.

Проект Expo уже инициализирован.

На данном этапе необходимо создать только визуальный каркас приложения.

Задачи:

1. Проверь текущее состояние проекта и установленные зависимости.
2. Убери демонстрационные экраны Expo, сохранив работоспособность навигации.
3. Подключи React Native Paper с учётом совместимости зависимостей.
4. Реализуй тёмную тему согласно SPEC.md.
5. Создай нижнее меню с пятью разделами:
   - Сегодня.
   - Программа.
   - Упражнения.
   - Прогресс.
   - ИИ-тренер.
6. Создай главный экран с названием FitMind AI, текущей датой и следующими элементами:
   - Карточка запланированной тренировки.
   - Кнопка «Начать тренировку».
   - Карточка недельной активности.
   - Карточка ИИ-тренера.
   - Иконка настроек.
7. Для остальных разделов создай простые временные экраны с названием соответствующего раздела.
8. Явно обозначь демонстрационные данные.
9. Создай README.md, ROADMAP.md и ARCHITECTURE.md.
10. Проверь TypeScript и совместимость зависимостей.

Пока не нужно реализовывать:

- Базу данных.
- Регистрацию тренировок.
- DeepSeek API.
- Камеру.
- Графики.
- Резервное копирование.

Сначала предоставь краткий план реализации. После моего подтверждения приступай к выполнению.

Не изменяй файлы за пределами проекта.

После завершения объясни, как проверить результат на моём Android-телефоне.

---

**Grok Build**

Сначала изучу техническое задание, инструкции для агентов и текущую структуру проекта, чтобы план каркаса опирался на реальное состояние, а не на предположения.

Проект уже на Expo SDK 58 с Expo Router и TypeScript в строгом режиме. Сейчас в нём стартовый шаблон: два демонстрационных экрана («Home» и «Explore») и нижнее меню из двух вкладок. React Native Paper ещё не подключён. Базы данных, тренировок и ИИ в коде нет.

## План визуального каркаса

1. **Зафиксировать текущее состояние.** Проверю зависимости и конфиг. Установлен Expo 58, React 19.3 и React Native 0.88. Линтер в зависимостях пока не настроен, скрипт `lint` есть.

2. **Убрать демо Expo.** Удалю экраны «Welcome to Expo» и «Explore» и компоненты шаблона, которые после этого никто не использует. Навигация Expo Router останется рабочей.

3. **Подключить React Native Paper.** Поставлю его командой `npx expo install`, чтобы версия совпала с SDK 58. Оберну приложение в провайдер Paper. Нижнее меню оставлю на Expo Router, чтобы маршруты не конфликтовали с навигатором Paper.

4. **Тёмная тема по цветам из ТЗ.** Фон `#111827`, карточки `#1F2937`, акцент `#2563EB`, акцент ИИ `#A78BFA`, успех, предупреждение и ошибка — как в SPEC.md. Приложение откроется сразу в тёмной теме. Переключатель светлой и системной темы — позже, вместе с настройками.

5. **Нижнее меню из пяти разделов:** Сегодня, Программа, Упражнения, Прогресс, ИИ-тренер. Настройки не будут вкладкой: иконка на главном экране откроет отдельный простой экран.

6. **Экран «Сегодня».** Заголовок FitMind AI, текущая дата, карточка запланированной тренировки, кнопка «Начать тренировку», карточка недельной активности, карточка ИИ-тренера и иконка настроек. Кнопка пока только показывает, что тренировка ещё не реализована. Все цифры и названия будут помечены как демонстрационные данные.

7. **Остальные разделы.** Короткие экраны только с названием раздела и пометкой, что содержимое появится на следующем этапе.

8. **Документация.** Перепишу README.md (как запустить на Android). Добавлю ROADMAP.md (этот этап и что дальше) и ARCHITECTURE.md (как устроен каркас и куда позже лягут база, тренировки и ИИ). Обновлю CHANGELOG.md. Пустые папки будущих модулей создавать не буду.

9. **Проверки.** TypeScript (`npx tsc --noEmit`) и совместимость зависимостей (`npx expo-doctor`). Базу, регистрацию тренировок, DeepSeek, камеру, графики и резервные копии не трогаю.

Файлы за пределами проекта менять не буду. К коду перейду после вашего подтверждения.

---

**User**

План согласован. Приступай к реализации. После завершения выполни проверки и предоставь отчёт.

---

**Grok Build**

План подтверждён — начинаю с проверки Expo SDK 58, текущих файлов и установки React Native Paper.

В проекте уже есть части каркаса — сначала сверю, что сделано, а что ещё нужно довести.

Каркас уже частично есть. Проверяю оставшиеся пробелы: старые демо-файлы, документацию и зависимости.

Каркас почти готов. Сверяю документацию и остатки демо-шаблона Expo.

Каркас почти готов, но проверки падают: нет части зависимостей, остались демо-экраны Expo и ошибки TypeScript. Исправляю это.

Зависимости установлены неполно, а типы маршрутов устарели. Переустанавливаю пакеты и дочищаю проект.

---

**User**

Продолжай

---

**Grok Build**

Продолжаю: исправлю ошибки TypeScript, обновлю типы маршрутов и дочищу остатки шаблона.

Обновляю типы маршрутов и проверяю, что TypeScript больше не ругается.

TypeScript и expo-doctor выглядят хорошо — отдельно перепроверю `tsc` и приведу документацию к финальному виду.

Уберу скрипт сброса шаблона и подправлю цвет иконки Android под тёмную тему.

Визуальный каркас FitMind AI готов. TypeScript и `expo-doctor` прошли без ошибок.

## 1. Что сделано

- Убраны демо-экраны Expo и лишние файлы шаблона.
- Подключены React Native Paper и зависимости навигации/иконок под Expo SDK 58.
- Включена тёмная тема по цветам из SPEC.md.
- Сделано нижнее меню из пяти разделов.
- Собран экран «Сегодня» с демо-карточками, кнопкой «Начать тренировку» и иконкой настроек.
- Для остальных разделов и настроек — временные экраны.
- Демо-данные явно помечены плашкой и меткой «Демо».
- Обновлены README, ROADMAP, ARCHITECTURE и CHANGELOG.

## 2. Какие файлы созданы или изменены

Основные: `src/app/_layout.tsx`, `src/app/(tabs)/*`, `src/app/settings.tsx`, `src/theme/*`, `src/components/*`, `src/features/today/demo-today.ts`, `src/utils/calendar.ts`, `app.json`, `package.json`, `README.md`, `ROADMAP.md`, `ARCHITECTURE.md`, `CHANGELOG.md`.

## 3. Какие проверки выполнены

- `npx tsc --noEmit` — без ошибок.
- `npx expo-doctor` — 20/20.
- Линтер и тесты пока не настроены.

## 4. Какие ограничения остались

База данных, запись тренировок, DeepSeek, камера, графики и резервное копирование не реализованы. Кнопка «Начать тренировку» только показывает сообщение об этом.

## 5. Как проверить на Android-телефоне

1. В папке проекта выполните:
   ```bash
   npm install
   npx expo start
   ```
2. Установите на телефон **Expo Go** (для SDK 58 нужна свежая версия).
3. Телефон и компьютер должны быть в одной Wi-Fi сети.
4. Откройте Expo Go и отсканируйте QR-код из терминала.
5. Если QR не открывается, в терминале нажмите `s` и выберите туннель.

На телефоне проверьте:

- тёмный фон;
- 5 пунктов нижнего меню;
- на «Сегодня» — FitMind AI, дата, карточки с «Демо», кнопка и настройки;
- остальные разделы открываются как временные экраны.

## 6. Предложение следующего этапа

Этап 2 по ROADMAP: локальная SQLite-база и мастер первоначальной настройки профиля.

Подтвердите, когда будете готовы продолжать.

---

**User**

Metro error: This operation was aborted

Code: http.js
  103 |         if (!res.writableEnded) {
  104 |             if (!controller.signal.aborted) {
> 105 |                 controller.abort();
      |                            ^
  106 |             }
  107 |             if (!req.destroyed) {
  108 |                 req.destroy();
Call Stack
  new DOMException (node:internal\per_context\domexception)
  AbortController.abort (node:internal\abort_controller)
  ServerResponse.<anonymous> (node_modules\expo-server\build\cjs\vendor\http.js:105:28)
  Object.onceWrapper (node:events)
  ServerResponse.emit (node:events)
  emitCloseNT (node:_http_server)
  Socket.onServerResponseClose (node:_http_server)
  Socket.emit (node:events)
  TCP.<anonymous> (node:net)

---

**Grok Build**

Сначала посмотрю полный вывод терминала и конфиг — эта ошибка часто связана с веб-режимом или оборванным запросом, а не с поломкой экранов.

Причина почти наверняка в веб-SSR режиме (`web.output: "server"`): запрос обрывается, Metro шумит. Для Android это не нужно — отключу SSR и проверю, не вернулись ли старые демо-файлы.

Переключу веб-режим с SSR на обычный SPA — для Android-приложения серверный рендеринг не нужен и как раз он порождает эту ошибку.

Меняю `web.output` на `"single"`: SSR для телефона не нужен и как раз он вызывает эту ошибку.

Это не поломка экранов FitMind AI.

**Что происходило:** в `app.json` стоял веб-режим `server` (SSR). При открытии/обновлении `http://localhost:8081` запрос обрывался, и Metro печатал `This operation was aborted`. Для Android через Expo Go этот веб-SSR не нужен.

**Что сделано:** веб-режим переключён на `single` (обычное SPA).

**Что сделать вам сейчас:**

1. В терминале с Expo нажмите `Ctrl+C`.
2. Запустите снова:
   ```bash
   npx expo start
   ```
3. Откройте приложение в Expo Go по QR-коду.

После перезапуска строки `λ Bundled ... render.js` и эта ошибка обычно пропадают. Сообщение `No apps connected` значит только то, что телефон ещё не подключён — после сканирования QR оно исчезнет.

Если на телефоне после перезапуска всё ещё пусто или красный экран — напишите, разберём дальше.

---

**User**

Этап 2 по ROADMAP: локальная SQLite-база и мастер первоначальной настройки профиля.

Готов продолжать.

---

**Grok Build**

Изучу ТЗ по профилю и SQLite, текущий каркас и документацию Expo SDK 58 — затем дам краткий план этапа 2.

Краткий план этапа 2. К коду перейду после вашего подтверждения.

## План: локальная база и профиль

### Цель этапа
При первом запуске открывается мастер настройки. Профиль и базовые настройки сохраняются в SQLite на телефоне и переживают перезапуск. Без интернета. Без DeepSeek, тренировок, упражнений и камеры.

### 1. Зависимости
Установить через `npx expo install` / совместимые версии:
- `expo-sqlite`
- `zod` — проверка данных профиля
- `zustand` — черновик мастера и состояние «профиль готов»

### 2. База данных (только нужное сейчас)
Создать слой `src/database/`:
- соединение, `PRAGMA foreign_keys = ON`, WAL
- таблица версий миграций
- **миграция 1** с таблицами:
  - `user_profile` — параметры, цели, ограничения (JSON там, где списки)
  - `app_settings` — тема, начало недели, отдых по умолчанию, вибрация, звук, keep-awake
  - `body_measurements` — первая запись веса при завершении мастера

Остальные таблицы из SPEC (упражнения, программы, тренировки, ИИ) **не создаём** на этом этапе.

Репозитории без SQL в экранах: профиль, настройки, измерение веса.

### 3. Мастер первого запуска
Отдельные экраны (группа маршрутов onboarding), пока профиль не сохранён:
1. Приветствие  
2. Основные параметры (возраст, рост, вес, целевой вес, пол — по желанию, стаж, тренировок в неделю, длительность, виды нагрузки)  
3. Цели с приоритетом  
4. Ограничения и предпочтения  
5. Проверка и сохранение  

Стартовые значения из раздела 3.4 SPEC — только подсказки, всё можно изменить. Вес обязателен к вводу.

После сохранения — переход в обычное приложение с нижним меню.

### 4. Настройки (без ИИ)
Экран настроек вместо заглушки:
- тема: тёмная / светлая / системная (подключить светлую тему Paper)
- начало недели: понедельник / воскресенье
- отдых по умолчанию, сек
- вибрация, звук, удержание экрана
- просмотр и редактирование профиля

Блок DeepSeek API — заглушка «появится позже».

### 5. Интеграция
- При старте: открыть БД → миграции → проверить профиль  
- Нет профиля → мастер; есть → вкладки  
- Демо-карточки на «Сегодня» пока остаются и остаются помеченными как демо  
- Обновить README, ROADMAP, ARCHITECTURE, CHANGELOG  
- Проверки: TypeScript и `expo-doctor`

### Не делаем сейчас
Упражнения, программы, запись тренировок, DeepSeek, камера, графики, резервные копии, полный набор таблиц SPEC.

---

Если план ок — напишите «согласовано» или что изменить (например, упростить мастер до 3 шагов).

---

**User**

Согласовано

---

**Grok Build**

План подтверждён — начинаю этап 2: зависимости, слой SQLite, мастер настройки и экран настроек.

Создаю доменные модели, слой базы данных и вспомогательные утилиты.

Вес в черновике мастера сделаю необязательным до сохранения — иначе стартовый профиль не пройдёт проверку.

Обновляю документацию и запускаю проверки TypeScript.

Этап 2 готов: локальная SQLite-база, мастер профиля и настройки без ИИ.

## 1. Что сделано

- Установлены `expo-sqlite`, Zod и Zustand.
- Создана БД `fitmind.db` с миграцией 1: профиль, настройки, измерения веса.
- Мастер первого запуска из 5 шагов со стартовыми значениями из ТЗ.
- После сохранения профиль и вес остаются на телефоне.
- Экран настроек: тема, начало недели, отдых, вибрация, звук, keep-awake, редактирование профиля.
- DeepSeek пока только заглушка.

## 2. Какие файлы созданы или изменены

Ключевые новые: `src/database/*`, `src/domain/*`, `src/app/onboarding/*`, `src/app/profile-edit.tsx`, `src/stores/*`, `src/features/profile/*`.

Обновлены: корневой `_layout`, настройки, экран «Сегодня», README, ROADMAP, ARCHITECTURE, CHANGELOG.

## 3. Какие проверки выполнены

- `npx tsc --noEmit` — без ошибок
- `npx expo-doctor` — 20/20

## 4. Какие ограничения остались

Нет упражнений, программ, записи тренировок, DeepSeek, камеры, графиков и резервных копий. Карточки на «Сегодня» по-прежнему демо, но вес уже берётся из профиля.

## 5. Что проверить на телефоне

1. Перезапустите сервер:
   ```bash
   npx expo start
   ```
2. Откройте приложение в Expo Go.
3. Должен открыться мастер. Укажите вес (например `98,4`) и сохраните.
4. Убедитесь, что открылся экран «Сегодня» и виден сохранённый вес.
5. Полностью закройте приложение и откройте снова — мастер не должен появиться.
6. Откройте настройки: смените тему, начало недели, отредактируйте профиль.

Если нужно пройти мастер заново: в Expo Go очистите данные приложения или удалите и установите Expo Go заново (это удалит локальную базу).

## 6. Предложение следующего этапа

Этап 3: справочник упражнений и тренировочная программа.

Подтвердите, когда будете готовы.

---

**User**

Android Bundled 1247ms node_modules\expo-router\entry.js (1930 modules)
 WARN  Route "./_layout.tsx" is missing the required default export. Ensure a React component is exported as default.
 WARN  Route "./profile-edit.tsx" is missing the required default export. Ensure a React component is exported as default.     
 WARN  Route "./onboarding/review.tsx" is missing the required default export. Ensure a React component is exported as default.
 WARN  Route "./_layout.tsx" is missing the required default export. Ensure a React component is exported as default.
 WARN  Route "./profile-edit.tsx" is missing the required default export. Ensure a React component is exported as default.
 WARN  Route "./onboarding/review.tsx" is missing the required default export. Ensure a React component is exported as default.
 ERROR  [Error: .omit() cannot be used on object schemas containing refinements] 

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)
 ERROR  [Error: .omit() cannot be used on object schemas containing refinements] 

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)
 ERROR  [Error: .omit() cannot be used on object schemas containing refinements]

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)
 ERROR  [Error: .omit() cannot be used on object schemas containing refinements]

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)
 ERROR  [Error: .omit() cannot be used on object schemas containing refinements]

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)
 ERROR  [Error: .omit() cannot be used on object schemas containing refinements] 

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)
 ERROR  [Error: .omit() cannot be used on object schemas containing refinements]

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)
 ERROR  [Error: .omit() cannot be used on object schemas containing refinements]

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: util.js
  440 |     const hasChecks = checks && checks.length > 0;
  441 |     if (hasChecks) {
> 442 |         throw new Error(".omit() cannot be used on object schemas containing refinements");
      |                        ^
  443 |     }
  444 |     const omitted = new Set(maskedKeys(schema, mask));
  445 |     const newShape = {};
Call Stack
  omit (node_modules\zod\v4\core\util.js:442:24)
  core.$constructor$argument_2.omit (node_modules\zod\v4\classic\schemas.js:888:25)
  <global> (src\domain\profile\schemas.ts:98:57)
  <global> (src\database\repositories\profile-repository.ts:3)
  <global> (src\components\app-bootstrap.tsx:7)
  <global> (src\app\_layout.tsx:10)
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)
 ERROR  [TypeError: Cannot read property 'ErrorBoundary' of undefined] 

Code: react.development.js
  1295 |     };
  1296 |     exports.useMemo = function (create, deps) {
> 1297 |       return resolveDispatcher().useMemo(create, deps);
       |                                         ^
  1298 |     };
  1299 |     exports.useOptimistic = function (passthrough, reducer) {
  1300 |       return resolveDispatcher().useOptimistic(passthrough, reducer);
Call Stack
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

Code: react.development.js
  1295 |     };
  1296 |     exports.useMemo = function (create, deps) {
> 1297 |       return resolveDispatcher().useMemo(create, deps);
       |                                         ^
  1298 |     };
  1299 |     exports.useOptimistic = function (passthrough, reducer) {
  1300 |       return resolveDispatcher().useOptimistic(passthrough, reducer);
Call Stack
  exports.useMemo (node_modules\react\cjs\react.development.js:1297:41)

---

**Grok Build**

Ошибка из‑за Zod 4: `.omit()` нельзя вызывать после `.superRefine()`. Исправляю схему профиля.

Исправлено.

**Причина:** в Zod 4 нельзя вызывать `.omit()` у схемы после `.superRefine()`. Из‑за этого падал импорт `_layout.tsx`, и Expo ошибочно писал, что нет `default export`.

**Что сделано:** схема профиля разделена на базовый объект и refinement; `omit` берётся только от базового объекта.

Обновите приложение в Expo Go (потяните вниз или нажмите `r` в терминале). Должен открыться мастер настройки без красного экрана.

---

**User**

Исправь. Вес должен быть с одним знаком после запятой

---

**Grok Build**

Проверю ввод и отображение веса и зафиксирую формат с одним знаком после запятой.

Добавляю округление веса до одного знака и единый формат отображения (`98,4`).

Готово. Вес теперь всегда с **одним знаком после запятой**.

- Ввод: не больше одного знака после `,` или `.`
- Сохранение: округление до `X,X` (например `98,4`)
- Показ: в мастере, профиле, настройках и на экране «Сегодня»

Обновите приложение в Expo Go и проверьте ввод веса.

---

**User**

Что заметил	Что изменить позднее
Названия вкладок обрезаются	Сократить до «План» и «База»
Предупреждение о демоданных занимает много места	Заменить компактной строкой
Карточки довольно крупные	Уменьшить внутренние отступы
Недельная активность представлена текстом	Сделать компактные карточки с крупными цифрами
Нижнее меню близко к системной полосе Android	Проверить Safe Area

---

**Grok Build**

Понял замечания с телефона. Краткая расшифровка:

| Замечание | Правка |
|---|---|
| Обрезаются названия вкладок | «Программа» → **План**, «Упражнения» → **База** |
| Плашка «Демонстрационные данные» слишком большая | Компактная одна строка |
| Карточки крупные | Меньше внутренние отступы |
| Недельная активность текстом | Компактные блоки с крупными цифрами |
| Меню близко к системной полосе | Учесть Safe Area снизу |

Это небольшая полировка интерфейса, не этап 3.

Сделать сейчас как быстрый UI-проход, или оставить на потом и идти к упражнениям и программе?

---

**User**

Сделать сейчас

---

**Grok Build**

Делаю быструю полировку UI: вкладки, компактное демо, карточки, недельная активность и Safe Area.

Готово. Обновите приложение в Expo Go.

Что изменилось:
- Вкладки: **План**, **База**, **ИИ** (короче, не обрезаются)
- Демо: одна строка `Демо · пример интерфейса, не ваши данные`
- Карточки плотнее
- Недельная активность: блоки с крупными цифрами
- Нижнее меню с отступом от системной полосы Android

Проверьте на телефоне, особенно низ экрана и читаемость цифр.

---

**User**

Не исправлена ошибка с кг в инофрмации о профиле, только целые числа могу вводить. Исправь

---

**Grok Build**

Проверю поля веса и обработку ввода — на Android часто блокируется десятичный разделитель.

На Android клавиатура `decimal-pad` часто блокирует запятую. Переключу поля веса на ввод, который принимает и запятую, и точку.

Исправлено.

**Причина:** на Android клавиатура `decimal-pad` часто **не даёт ввести запятую** — система её отбрасывает.

**Что сделано:** для полей веса на Android открывается обычная клавиатура, где можно набрать и `,` и `.`. Значение по-прежнему сохраняется с одним знаком: `118,5`.

Обновите приложение и попробуйте ввести, например, `118,5` в поле «Текущий вес».

---

**User**

Да, теперь верно, но открывается вся клавиатоура для ввода цифр не удобно исправь

---

**Grok Build**

Верну цифровую клавиатуру: на Android точка на ней будет превращаться в запятую в поле.

Готово.

Снова открывается **цифровая клавиатура**. На Android в ней есть **точка**, а не запятая — это ограничение системы. При вводе `98.4` в поле сразу станет `98,4`.

Обновите приложение и проверьте: цифры + точка на клавиатуре.

---

**User**

При нажатии кнопки сохранить получаем ошибку. Оставь на кнопке только текст сохранить, чтобы он полностью поместился

---

**Grok Build**

Исправляю ошибку `crypto` при сохранении и сокращаю текст кнопки до «Сохранить».

Исправлено.

1. Ошибка `crypto` — на телефоне нет `crypto.randomUUID`. Генерация ID теперь работает без него.
2. На кнопке теперь только **«Сохранить»**.

Обновите приложение и снова нажмите «Сохранить».

---

**User**

В настройках не сохраняется параметр отдых по умолчанию, сек

---

**Grok Build**

Сохранение сейчас только на `onBlur`, а на Android оно часто не срабатывает. Сделаю надёжное сохранение при уходе с поля и при изменении других настроек.

Исправлено.

На Android поле часто не успевало сохранить значение при уходе с него. Теперь отдых сохраняется:
- при нажатии **«Сохранить отдых»**;
- при завершении ввода на клавиатуре;
- вместе с другими настройками (тема, переключатели).

Обновите приложение и проверьте: введите, например, `120` и нажмите «Сохранить отдых».

---

**User**

Кнопку сохранить отдых можно убрать. Работает только если после ввода нажать ОК на цифровой клавиатуре, если просто поменять и выйти не сохраняется

---

**Grok Build**

Уберу кнопку и сохраню значение при уходе с экрана и после паузы при вводе — не только по DONE.

Готово.

Кнопку убрал. Теперь «Отдых по умолчанию» сохраняется:
- при выходе из настроек (стрелка назад);
- при уходе с поля;
- вместе с другими настройками.

Проверьте: измените значение, сразу выйдите назад и снова откройте настройки — число должно остаться.

---

**User**

Нам нужна возможность удаления профиля, чтобы приложение снова могло стартовать с ввода первоначальных данных

---

**Grok Build**

Добавлю удаление профиля с подтверждением и возвратом к мастеру настройки.

Готово.

В **Настройках** внизу есть блок «Сброс профиля» → **Удалить профиль**.

После подтверждения:
- удаляются профиль и записи веса;
- тема и остальные настройки остаются;
- снова открывается мастер первоначальной настройки.

Обновите приложение и проверьте этот сценарий.

---

**User**

Этап 3: справочник упражнений и тренировочная программа.

---

**Grok Build**

Сначала сверю ROADMAP и ТЗ по упражнениям и программам, затем дам краткий план этапа 3.

Краткий план этапа 3. К коду перейду после вашего подтверждения.

## План: упражнения и программа

### Цель этапа
Пользователь сможет вести справочник упражнений и тренажёров, собрать тренировочную программу с днями и упражнениями, назначить дни на неделю. Всё локально в SQLite. Без камеры, без записи тренировки, без ИИ.

### 1. База данных — миграция 2
Новые таблицы:
- `exercises`, `exercise_muscles`
- `equipment`, `exercise_equipment`
- `programs`, `program_versions`
- `workout_templates`, `workout_template_items`

Фотографии и таблицы истории тренировок **не делаем** (этапы 4 и 7).

Стартовый набор: несколько упражнений под профиль из ТЗ (верх тела, плавание, велотренажёр) — как редактируемые данные, не жёсткая логика.

### 2. Раздел «База» (упражнения)
- Список с поиском и фильтрами: категория, мышца, избранное, архив
- Создание / редактирование упражнения
- Карточка тренажёра: создание, привязка к упражнению
- Избранное и архив без удаления истории (истории пока нет)

Поля упражнения по SPEC, кроме фото.

### 3. Раздел «План» (программа)
- Список программ, одна активная
- Создание / редактирование / архивирование / копирование
- Дни программы: добавить, упорядочить
- В дне: силовые, плавание, велотренажёр с плановыми параметрами
- Назначение дням недели **или** плавающий график без дней
- Версионирование: при изменении активной программы — новая версия (сравнение версий — упрощённо или позже)

### 4. Экран «Сегодня»
Подтянуть **реальную** запланированную тренировку из активной программы (по дню недели или по порядку). Демо-карточки убрать или оставить только там, где данных ещё нет.

Кнопка «Начать тренировку» пока по-прежнему заглушка (этап 4).

### 5. Архитектура и проверки
- Модули: `features/exercises`, `features/equipment`, `features/programs`
- Репозитории без SQL в экранах, Zod-схемы
- Обновить README, ROADMAP, ARCHITECTURE, CHANGELOG
- `tsc` и `expo-doctor`

### Не делаем сейчас
Запись подходов, камера/фото, DeepSeek, графики, полное сравнение версий программы, резервные копии.

---

Если план ок — напишите «согласовано» или что упростить/убрать (например, без тренажёров в этом этапе или без копирования программ).

---

**User**

План третьего этапа согласован. Приступай к реализации с учётом следующих дополнений и уточнений.

В рамках этапа необходимо реализовать не только справочник упражнений и тренировочные программы, но и полноценное календарное планирование тренировок с возможностью переноса, отмены и сохранения причин изменения расписания.

Обнови SPEC.md с учётом согласованных дополнений, не удаляя остальные требования.

## 1. Версионирование программ

Версионирование является критически важным для будущей интеграции с DeepSeek.

- Каждая сохранённая версия программы должна содержать собственный неизменяемый снимок тренировочных дней, упражнений и плановых параметров.
- Изменение опубликованной версии программы должно создавать новую версию.
- Не создавать отдельную версию на каждое изменение поля во время редактирования. Новая версия создаётся при сохранении изменений.
- Предыдущие версии не должны изменяться.
- Сохранить стабильные логические идентификаторы тренировочных дней и элементов программы между версиями, чтобы в будущем можно было сопоставлять изменения.
- Предусмотреть дату создания версии, источник изменения (manual, ai), комментарий и причину изменения.
- Создание версии выполнять в транзакции.
- Полноценный интерфейс сравнения версий можно отложить, но модель данных должна его поддерживать.
- Перенос или отмена отдельной запланированной тренировки не должны создавать новую версию программы.

## 2. Справочник упражнений и тренажёров

Упражнение и тренажёр являются отдельными сущностями.

Одно упражнение может выполняться на нескольких тренажёрах.

Для тренажёра предусмотреть:

- Название.
- Производителя и модель.
- Спортивный зал или его название.
- Расположение или номер.
- Минимальный и максимальный доступный вес.
- Шаг изменения веса.
- Настройки сиденья, спинки и рукояток.
- Дополнительные комментарии.

При добавлении упражнения в тренировочную программу пользователь должен иметь возможность выбрать конкретный тренажёр, если упражнение предполагает его использование.

Для гантелей предусмотреть указание способа учёта веса: вес одной гантели или суммарный вес двух гантелей.

Предусмотреть возможность указать доступные веса оборудования, включая нестандартные интервалы между ними.

Архивирование упражнения или тренажёра не должно разрушать существующие программы и их исторические версии. Архивные сущности не должны предлагаться при создании новых элементов программы.

Фотографии на данном этапе не реализуем, но обязательно фиксируем их в ROADMAP. Фотографии должны быть реализованы до начала полноценной эксплуатации приложения в спортзале.

## 3. Типы тренировочной нагрузки

Реализовать отдельные типизированные модели плановых параметров.

### 3.1. Силовые упражнения

- Количество подходов.
- Минимальное и максимальное количество повторений.
- Рабочий вес.
- Способ учёта веса.
- Время отдыха.
- Целевой RIR — необязательно.
- Выбранный тренажёр — при наличии.
- Комментарий.

### 3.2. Плавание

- Плановая дистанция в метрах.
- Длина бассейна.
- Стиль плавания.
- Плановая продолжительность — необязательно.
- Целевая интенсивность — необязательно.
- Комментарий.

### 3.3. Велотренажёр

- Плановая дистанция — необязательно при наличии продолжительности.
- Плановая продолжительность — необязательно при наличии дистанции.
- Уровень сопротивления — необязательно.
- Целевая интенсивность — необязательно.
- Комментарий.

Для каждого типа нагрузки использовать отдельную Zod-схему или discriminated union.

Не требовать заполнения полей, не относящихся к выбранному типу нагрузки.

В одном тренировочном дне разрешить произвольное сочетание силовых и кардиоупражнений.

## 4. Управление программами

- Одновременно может существовать только одна активная программа.
- Обеспечить это ограничение не только в интерфейсе, но и на уровне базы данных.
- Активацию другой программы выполнять транзакционно.
- При копировании программы создавать независимую программу с собственными идентификаторами.
- Не изменять исходную программу при редактировании её копии.
- Предусмотреть возможность отсутствия активной программы.
- Не допускать активацию программы без тренировочных дней.
- При изменении или архивировании программы сохранять историю её календарного планирования.

## 5. Архитектура календарного планирования

Разделить три самостоятельные сущности:

1. Тренировочная программа — содержание и структура тренировок.
2. Запланированная тренировка — конкретное событие в календаре.
3. Фактическая тренировка — результат выполнения запланированной или произвольной тренировки.

На третьем этапе реализуются первые две сущности.

Фактические тренировки будут реализованы на четвёртом этапе.

Календарный план не должен представлять собой только динамическое вычисление тренировок на основании дней недели.

Каждая конкретная запланированная тренировка должна иметь постоянный идентификатор и сохраняться в SQLite. Это необходимо для хранения истории отмен, переносов и последующего сопоставления с фактическим выполнением.

### 5.1. Режимы планирования

Поддержать два режима.

**Фиксированный недельный график**

Пользователь назначает тренировочные дни программы на конкретные дни недели.

Например:

- Понедельник — тренировка A.
- Среда — тренировка B.
- Пятница — тренировка C.
- Воскресенье — тренировка D.

Конкретные тренировки автоматически создаются в календаре на основании расписания.

**Плавающий график**

Тренировочные дни выполняются в заданной последовательности без обязательной привязки к дням недели.

Например:

- Тренировка A.
- Тренировка B.
- Тренировка C.
- Тренировка D.
- Повторение цикла.

Пользователь самостоятельно назначает следующую тренировку на удобную дату.

Предусмотреть:

- Целевое количество тренировок в неделю.
- Текущую позицию в последовательности.
- Ручное планирование следующих тренировок.
- Возможность изменения порядка.
- Возможность пропустить тренировочный день с явным подтверждением пользователя.

На третьем этапе текущая позиция управляется пользователем вручную.

В дальнейшем позиция должна изменяться после фактического завершения тренировки.

Перенос или отмена тренировки не должны автоматически продвигать последовательность. Пользователь должен иметь возможность сохранить отменённый тренировочный день следующим в очереди либо явно перейти к следующему дню.

### 5.2. Календарь тренировок

В разделе «План» создать два режима отображения:

- Программа.
- Календарь.

Календарь должен поддерживать недельное и месячное отображение.

В календаре показывать:

- Запланированные тренировки.
- Перенесённые тренировки.
- Отменённые тренировки.
- Пропущенные тренировки.
- Выполненные тренировки — после реализации четвёртого этапа.
- Дни отдыха.
- Текущую дату.

При выборе даты отображать список тренировок на этот день.

Разрешить наличие нескольких запланированных тренировок в один день, но предупреждать пользователя о возможном пересечении времени или высокой нагрузке.

### 5.3. Карточка запланированной тренировки

Каждая запись должна содержать:

- Уникальный идентификатор.
- Идентификатор программы.
- Идентификатор версии программы.
- Идентификатор шаблона тренировочного дня.
- Стабильный логический идентификатор тренировочного дня.
- Название тренировки.
- Первоначальную запланированную дату.
- Первоначальное запланированное время — необязательно.
- Текущую запланированную дату.
- Текущее запланированное время — необязательно.
- Плановую продолжительность — необязательно.
- Статус.
- Источник создания: автоматически по расписанию или вручную.
- Признак ручного изменения расписания.
- Количество переносов.
- Комментарий.
- Дату создания.
- Дату последнего изменения.

На следующем этапе предусмотреть связь с фактической тренировкой.

Первоначальные дата и время не должны перезаписываться при переносах.

### 5.4. Статусы тренировок

Использовать следующие основные статусы:

- PLANNED — запланирована.
- IN_PROGRESS — выполняется.
- COMPLETED — выполнена.
- CANCELLED — отменена.
- MISSED — пропущена.

На третьем этапе активно используются PLANNED, CANCELLED и MISSED.

IN_PROGRESS и COMPLETED будут задействованы после реализации фактических тренировок.

Перенос является событием изменения расписания, а не конечным статусом тренировки.

Перенесённая тренировка сохраняет статус PLANNED, но отображается в интерфейсе с отметкой «Перенесена».

Не создавать новый экземпляр тренировки при каждом переносе.

Не имитировать фактическое выполнение тренировок.

## 6. Перенос тренировок

Пользователь должен иметь возможность перенести любую запланированную тренировку.

Действие доступно:

- На главном экране «Сегодня».
- В календаре.
- В карточке запланированной тренировки.

При переносе открывать диалог, содержащий:

- Название тренировки.
- Текущую запланированную дату.
- Выбор новой даты.
- Выбор нового времени — необязательно.
- Причину переноса — необязательно.
- Дополнительный комментарий — необязательно.

Быстрые варианты переноса:

- На сегодня.
- На завтра.
- На ближайший свободный день.
- На следующую неделю.
- Выбрать дату вручную.

Показывать только актуальные и допустимые варианты.

Если на выбранную дату уже запланирована другая тренировка, предложить:

- Оставить обе тренировки.
- Поменять тренировки местами.
- Выбрать другую дату.

Не выполнять автоматическое изменение остальных тренировок без подтверждения пользователя.

При переносе сохранять:

- Идентификатор запланированной тренировки.
- Предыдущую дату и время.
- Новую дату и время.
- Дату фактического принятия решения.
- Причину переноса.
- Комментарий.
- Порядковый номер переноса.

Разрешить повторные переносы без потери истории предыдущих изменений.

Тренировка после переноса сохраняет связь с исходной программой и версией программы.

Перенос не должен считаться отменой или пропуском тренировки.

## 7. Отмена тренировок

Пользователь должен иметь возможность отменить запланированную тренировку с указанием причины.

Действие доступно:

- На главном экране.
- В календаре.
- В карточке запланированной тренировки.

При нажатии «Отменить тренировку» открывать диалог.

Поля:

- Название тренировки.
- Запланированная дата.
- Основная причина отмены.
- Дополнительные причины — необязательно.
- Комментарий — необязательно.

Основная причина отмены должна быть выбрана обязательно. При этом пользователь имеет право выбрать вариант «Не хочу указывать причину».

После подтверждения:

- Изменить статус на CANCELLED.
- Сохранить дату и время отмены.
- Сохранить причины и комментарий.
- Добавить событие отмены в историю планирования.
- Сохранить первоначальную и последнюю запланированные даты.
- Не удалять запись из базы данных.

Для плавающего графика дополнительно предложить:

- Оставить этот тренировочный день следующим в очереди.
- Перейти к следующему тренировочному дню программы.

По умолчанию сохранять отменённый тренировочный день следующим в очереди.

Отмена должна относиться только к выбранному календарному событию.

Отмена конкретной тренировки не должна удалять тренировочный день из программы или изменять регулярное расписание.

### 7.1. Восстановление отменённой тренировки

Предусмотреть возможность восстановления отменённой тренировки.

При восстановлении:

- Предложить исходную или новую дату.
- Вернуть статус PLANNED.
- Сохранить событие восстановления в истории.
- Не удалять информацию о предыдущей отмене.

### 7.2. Постоянное изменение расписания

Если пользователь хочет изменить все будущие тренировки определённого дня, предоставить отдельное действие «Изменить регулярное расписание».

Чётко разделять:

- Перенос одной тренировки.
- Отмену одной тренировки.
- Постоянное изменение расписания программы.

Постоянное изменение расписания должно обрабатываться в соответствии с моделью версионирования программы.

## 8. Справочник причин отмены и переноса

Реализовать единый справочник причин изменения расписания.

Начальные значения:

- WORK — рабочая занятость.
- FAMILY — семейные обстоятельства.
- NO_TIME — недостаток времени.
- PHYSICAL_FATIGUE — физическая усталость.
- SLEEP_DEFICIT — недостаток сна.
- POOR_HEALTH — плохое самочувствие.
- PAIN — боль или дискомфорт.
- LOW_MOTIVATION — отсутствие мотивации.
- EMOTIONAL_FATIGUE — эмоциональная усталость.
- TRAVEL — поездка или командировка.
- GYM_UNAVAILABLE — недоступность спортзала.
- WEATHER — погодные или транспортные обстоятельства.
- PLANNED_RECOVERY — осознанный дополнительный отдых.
- SCHEDULE_CONFLICT — конфликт расписания.
- OTHER — другая причина.
- NOT_DISCLOSED — не хочу указывать причину.

Для причин предусмотреть категории:

- Организационные.
- Физическое состояние и восстановление.
- Мотивация и эмоциональное состояние.
- Осознанное изменение плана.
- Другие.
- Неизвестные.

Категории нужны для будущей агрегированной аналитики.

Хранить стабильные идентификаторы причин отдельно от отображаемых названий.

Предусмотреть возможность:

- Добавить пользовательскую причину.
- Архивировать пользовательскую причину.
- Выбрать несколько причин.
- Указать основную причину.
- Добавить произвольный комментарий.

Изменение названия или архивирование причины не должно разрушать исторические данные.

Не определять психологическое или физическое состояние пользователя автоматически только на основании выбранной причины.

## 9. Пропущенные тренировки

Различать осознанную отмену и фактический пропуск.

Отменённая тренировка — пользователь самостоятельно принял решение не выполнять её.

Пропущенная тренировка — запланированная дата прошла, но тренировка не была начата, отменена или перенесена.

Если наступил следующий календарный день, а предыдущая запланированная тренировка не имеет фактического результата, обозначать её как MISSED.

Учитывать локальную дату и часовой пояс календарного события.

Не помечать как пропущенные дни отдыха и даты, на которые тренировки не были запланированы.

При следующем открытии приложения предложить обработать пропущенную тренировку:

- Перенести.
- Отменить с указанием причины.
- Оставить пропущенной.
- Указать причину пропуска.
- Внести фактическую тренировку задним числом — после реализации четвёртого этапа.

Не придумывать причину пропуска автоматически.

Если причина неизвестна, сохранять её как неизвестную.

Автоматическое определение пропущенных тренировок должно работать при запуске приложения и возвращении из фонового режима.

Не требовать постоянной работы приложения в фоне.

После реализации четвёртого этапа учитывать наличие связанной активной или завершённой тренировочной сессии.

## 10. История планирования

Создать отдельный журнал изменений запланированных тренировок.

Сохранять события:

- CREATED — создана.
- RESCHEDULED — перенесена.
- CANCELLED — отменена.
- RESTORED — восстановлена.
- MARKED_MISSED — отмечена пропущенной.
- REASON_UPDATED — уточнена причина.
- SWAPPED — изменён порядок или выполнен обмен датами.
- SEQUENCE_ADVANCED — пользователь явно перешёл к следующему тренировочному дню.
- PROGRAM_VERSION_UPDATED — обновлена привязка будущей тренировки к версии программы.
- STARTED — начата, резерв для четвёртого этапа.
- COMPLETED — завершена, резерв для четвёртого этапа.

Каждое событие содержит:

- Уникальный идентификатор.
- Идентификатор запланированной тренировки.
- Тип события.
- Предыдущий статус.
- Новый статус.
- Предыдущую дату и время.
- Новую дату и время.
- Причины изменения.
- Комментарий.
- Источник события: user, system, ai.
- Дату и время события.
- Дополнительные типизированные данные при необходимости.

Источник ai резервируется для будущих этапов. ИИ не реализуется сейчас.

События истории должны быть неизменяемыми.

Если пользователь уточняет причину ранее отменённой тренировки, добавлять новое событие REASON_UPDATED, а не уничтожать предыдущую информацию.

Изменение текущего состояния тренировки и запись соответствующего события выполнять в одной транзакции.

В карточке тренировки предусмотреть просмотр истории изменений.

## 11. Автоматическое формирование календаря

Для фиксированного недельного графика реализовать автоматическое создание запланированных тренировок на ограниченный будущий период.

Предлагаемый начальный горизонт планирования — 28 дней.

При запуске приложения при необходимости пополнять календарный план до заданного горизонта.

Требования:

- Не создавать дублирующиеся тренировки.
- Не восстанавливать ранее отменённые тренировки автоматически.
- Не возвращать перенесённые тренировки на первоначальную дату.
- Не перезаписывать ручные изменения пользователя.
- Не создавать задним числом фиктивные пропущенные тренировки до даты начала программы.
- Учитывать существующие запланированные события.
- Учитывать изменения версии программы.
- Использовать стабильные ключи календарных событий.
- Обеспечить идемпотентность повторной генерации расписания.

При изменении регулярного расписания показать пользователю, какие будущие тренировки будут затронуты.

Обновление расписания должно применяться только к будущим тренировкам после подтверждения пользователя.

Исторические, отменённые, пропущенные и выполненные тренировки не изменять.

Перенесённые вручную будущие тренировки сохранять по умолчанию.

При изменении содержания программы разрешить обновить будущие запланированные тренировки до новой версии программы с сохранением соответствующего события истории.

Не обновлять автоматически исторические версии.

Для плавающего графика не создавать произвольные даты без участия пользователя.

## 12. Главный экран «Сегодня»

Главный экран должен показывать реальные данные активной программы и календарного плана.

### 12.1. Если сегодня запланирована тренировка

Отображать:

- Название тренировки.
- Название программы.
- Запланированное время.
- Количество упражнений.
- Плановые силовые и кардионагрузки.
- Признак переноса, если применимо.

Основные действия:

- Начать тренировку.
- Перенести.
- Отменить.
- Посмотреть подробности.

Кнопка «Начать тренировку» пока может быть неактивной с пояснением, что функциональность появится на следующем этапе.

### 12.2. Если тренировки сегодня нет

Отображать:

- День отдыха или отсутствие запланированной тренировки.
- Ближайшую запланированную тренировку.
- Кнопку «Запланировать тренировку».

Не обозначать день отдыха как пропуск.

### 12.3. Если активной программы нет

Показать сообщение «Тренировочная программа не создана или не активирована».

Предоставить кнопку перехода к созданию программы.

Если имеются ранее запланированные тренировки, позволить просмотреть их и принять решение о дальнейшем выполнении.

### 12.4. Если тренировка отменена

Отображать:

- Статус «Отменена».
- Причину отмены.
- Возможность восстановления.
- Следующую запланированную тренировку.

### 12.5. Если имеются пропущенные тренировки

Показать компактное ненавязчивое уведомление с возможностью уточнить их статус.

Не использовать обвиняющие формулировки и не требовать немедленного действия.

## 13. Недельная активность и регулярность

Убрать демонстрационные показатели с главного экрана.

На данном этапе можно рассчитывать реальные показатели календарного планирования:

- Целевое количество тренировок в неделю.
- Количество первоначально запланированных тренировок.
- Количество актуальных запланированных тренировок.
- Количество отменённых тренировок.
- Количество пропущенных тренировок.
- Количество уникальных перенесённых тренировок.
- Количество событий переноса.

После реализации четвёртого этапа добавить:

- Количество выполненных тренировок.
- Количество частично выполненных тренировок.
- Выполнение недельной цели.
- Выполнение первоначального календарного плана.
- Выполнение скорректированного календарного плана.
- Фактическую продолжительность.
- Силовой объём.
- Дистанции кардио.

Различать выполнение недельной цели и соблюдение конкретного расписания.

Например, если пользователь планировал четыре тренировки и выполнил четыре, но две перенёс на другие дни той же недели, недельная цель выполнена полностью.

Перенос сам по себе не должен снижать показатель выполнения недельной цели.

Отменённые и пропущенные тренировки не удалять из исторической статистики.

Для тренировок, перенесённых между неделями, отдельно учитывать исходную неделю планирования и фактическую неделю выполнения.

Не учитывать одну тренировку дважды в итоговом количестве выполненных тренировок.

На третьем этапе не показывать нулевой показатель фактической активности как подтверждённое отсутствие тренировок, поскольку их регистрация ещё не реализована.

## 14. Подготовка данных для будущего ИИ-тренера

Интеграцию DeepSeek на данном этапе не реализовывать.

Однако архитектура должна позволять в дальнейшем анализировать:

- Частоту отмен тренировок.
- Частоту переносов.
- Количество повторных переносов одной тренировки.
- Основные причины изменения расписания.
- Распределение причин по категориям.
- Дни недели, в которые тренировки чаще отменяются.
- Время суток, в которое тренировки чаще переносятся.
- Тренировочные дни программы, которые чаще пропускаются.
- Взаимосвязь между содержанием тренировок и отменами.
- Разницу между первоначальным и скорректированным расписанием.
- Частоту отмен из-за усталости или плохого восстановления.
- Частоту отмен из-за недостатка мотивации.
- Частоту отмен из-за рабочих и семейных обстоятельств.
- Возвращение к тренировкам после перерыва.
- Реалистичность установленной недельной цели.
- Эффективность фиксированного и плавающего графиков.

В дальнейшем ИИ должен иметь возможность предлагать:

- Изменение дней и времени тренировок.
- Переход на плавающий график.
- Сокращение продолжительности отдельных тренировок.
- Изменение распределения нагрузки.
- Альтернативные короткие тренировки при недостатке времени.
- Дополнительные дни восстановления.
- Корректировку недельной цели.
- Персональные рекомендации по поддержанию мотивации.
- Способы возвращения к программе после перерыва.

Все рекомендации должны основываться на фактических данных.

Отмена по причине боли, плохого самочувствия или недостаточного восстановления не должна автоматически интерпретироваться как недостаток дисциплины.

ИИ не должен мотивировать пользователя тренироваться вопреки боли или выраженной усталости.

Не использовать чувство вины, стыда, давление или обвинения в мотивационных сообщениях.

Комментарии пользователя могут содержать чувствительные сведения. При будущей интеграции ИИ предусмотреть отдельное согласие на передачу таких комментариев внешнему сервису.

## 15. Дополнения к модели базы данных

Помимо ранее согласованных таблиц:

- exercises
- exercise_muscles
- equipment
- exercise_equipment
- programs
- program_versions
- workout_templates
- workout_template_items

Предусмотреть следующие дополнительные сущности.

### 15.1. scheduled_workouts

Конкретные запланированные тренировочные события.

Содержит:

- id
- program_id
- program_version_id
- workout_template_id
- logical_template_id
- schedule_occurrence_key
- original_scheduled_date
- original_scheduled_time
- scheduled_date
- scheduled_time
- timezone
- planned_duration_minutes
- status
- creation_source
- is_manually_modified
- reschedule_count
- cancelled_at
- notes
- created_at
- updated_at

Время тренировки может отсутствовать, если пользователь планирует только день.

Для событий без времени применять локальную календарную дату.

### 15.2. workout_schedule_events

История изменений расписания.

Содержит:

- id
- scheduled_workout_id
- event_type
- previous_status
- new_status
- previous_scheduled_date
- previous_scheduled_time
- new_scheduled_date
- new_scheduled_time
- comment
- source
- metadata_json
- created_at

### 15.3. schedule_change_reasons

Справочник причин отмен, переносов и пропусков.

Содержит:

- id
- code
- name
- category
- is_system
- is_archived
- created_at
- updated_at

### 15.4. workout_schedule_event_reasons

Связующая таблица причин и событий изменения расписания.

Содержит:

- id
- event_id
- reason_id
- reason_name_snapshot
- reason_category_snapshot
- is_primary

Для каждого события допускается несколько причин, но не более одной основной причины.

### 15.5. Состояние расписания программы

Предусмотреть сущность или соответствующие поля для хранения:

- Режима планирования.
- Целевого количества тренировок в неделю.
- Даты начала расписания.
- Текущей позиции плавающего графика.
- Параметров регулярного расписания.
- Горизонта автоматического планирования.

Точную физическую структуру хранения определить с учётом уже существующей архитектуры.

### 15.6. Общие требования

- Использовать UUID.
- Обеспечить ссылочную целостность.
- Использовать транзакции.
- Предусмотреть индексы по датам, статусам, программам и типам событий.
- Обеспечить уникальность автоматически создаваемых календарных событий.
- Не допускать каскадного удаления исторических данных.
- Не хранить одну и ту же информацию в нескольких независимых источниках истины.
- Если reschedule_count хранится как агрегированное поле, обновлять его транзакционно вместе с событием истории.
- Предусмотреть будущую связь workout_sessions с scheduled_workouts.
- Использовать версионируемые миграции SQLite.

Если миграция второго этапа уже применена, не редактировать её задним числом. Создать следующую миграцию.

Названия таблиц и полей допускается адаптировать к существующим соглашениям проекта при сохранении описанной бизнес-логики.

## 16. Стартовые данные

Добавить редактируемый набор упражнений:

- Жим гантелей лёжа.
- Жим гантелей вверх от плеч.
- Разведение гантелей в стороны.
- Сгибание рук на бицепс.
- Разгибание рук на трицепс.
- Тяга верхнего блока.
- Горизонтальная тяга.
- Сведение рук в тренажёре.
- Тяга гантели к поясу.
- Плавание брассом.
- Велотренажёр.

Не создавать вымышленные фактические результаты тренировок.

Стартовые данные должны добавляться однократно.

Повторный запуск приложения или применение миграции не должны восстанавливать удалённые или архивированные пользователем стартовые записи.

## 17. Интерфейс

Дополнительно исправить замечания первого этапа:

- Сократить названия вкладок до «Сегодня», «План», «База», «Прогресс», «ИИ-тренер».
- Проверить Safe Area нижней навигации.
- Сделать главный экран более компактным.
- Сохранить текущую цветовую схему.
- Обеспечить удобное редактирование числовых значений с поддержкой дробных чисел и запятой.

Для календаря использовать визуально различимые состояния:

- Запланирована — синий.
- Перенесена — фиолетовый.
- Выполнена — зелёный.
- Отменена — нейтральный серый.
- Пропущена — приглушённый янтарный.
- День отдыха — нейтральный фон.

Не использовать цвет как единственный способ обозначения статуса.

Отмена и пропуск тренировки не являются системными ошибками, поэтому не оформлять их как критические предупреждения.

Диалоги переноса и отмены должны быть компактными и удобными для использования одной рукой.

Добавить модуль src/features/schedule для календарного планирования и соответствующей бизнес-логики.

Не размещать SQL-запросы непосредственно в компонентах интерфейса.

## 18. Тестирование

Помимо TypeScript и expo-doctor, выполнить линтер и доступные автоматизированные тесты.

### 18.1. Программы и упражнения

Проверить:

- Создание и сохранение новой версии программы.
- Неизменяемость предыдущей версии.
- Активацию только одной программы.
- Независимость копии программы.
- Валидацию параметров разных типов нагрузки.
- Архивирование упражнения без нарушения ссылочной целостности.
- Повторную инициализацию стартовых данных.
- Миграцию существующей базы без потери профиля пользователя.

### 18.2. Календарное планирование

Проверить:

- Создание тренировок по фиксированному расписанию.
- Отсутствие дублей при повторном запуске приложения.
- Работу плавающего графика.
- Ручное назначение тренировки на дату.
- Перенос тренировки внутри недели.
- Перенос тренировки на другую неделю.
- Повторный перенос одной тренировки.
- Сохранение первоначальной даты после нескольких переносов.
- Сохранение истории каждого переноса.
- Обработку конфликта расписания.
- Обмен тренировок датами.
- Отмену тренировки с указанием причины.
- Отмену с несколькими причинами.
- Отмену без раскрытия причины.
- Восстановление отменённой тренировки.
- Отсутствие автоматического восстановления отменённых тренировок.
- Отсутствие автоматического возврата перенесённых тренировок.
- Определение пропущенной тренировки.
- Отсутствие ложных пропусков в дни отдыха.
- Обработку пропущенной тренировки после запуска приложения.
- Уточнение причины пропуска.
- Сохранение истории при изменении программы.
- Сохранение календарных исключений при изменении регулярного расписания.
- Отсутствие двойного учёта перенесённых тренировок.
- Корректную работу при смене часового пояса.
- Корректную работу на границе суток и календарных недель.
- Сохранение данных после перезапуска приложения.
- Работу календаря без интернета.

Не удалять существующие пользовательские данные для упрощения миграции.

## 19. Ограничения текущего этапа

На третьем этапе не реализовывать:

- Фактическую запись тренировок.
- Запись подходов.
- Таймер отдыха.
- Камеру и фотографии.
- DeepSeek API.
- Чат с ИИ.
- Автоматическую мотивацию через ИИ.
- Полноценные аналитические графики.
- Резервное копирование.
- Полноценное сравнение версий программ.

Все необходимые отложенные функции зафиксировать в ROADMAP.

## 20. Завершение этапа

Обновить:

- SPEC.md.
- README.md.
- ROADMAP.md.
- ARCHITECTURE.md.
- CHANGELOG.md.

После реализации предоставить:

1. Перечень выполненных функций.
2. Схему новых таблиц и их связей.
3. Описание механизма версионирования программ.
4. Описание механизма автоматического формирования календаря.
5. Описание жизненного цикла запланированной тренировки.
6. Описание хранения истории отмен и переносов.
7. Описание будущей интеграции календарного плана с фактическими тренировками.
8. Результаты фактически выполненных проверок.
9. Известные ограничения.
10. Чек-лист ручного тестирования на Android.

Не переходить к следующему этапу без моего подтверждения.

---

**Grok Build**

Этап 3 большой: сначала обновлю SPEC.md, затем миграцию БД, домен, сервисы расписания и интерфейс.

Слой данных готов — продолжаю сервисы расписания и экраны «База», «План» и «Сегодня».

Проверяю результат агента и закрываю критичные пробелы — в первую очередь ручное планирование для плавающего графика.

Добавляю ручное планирование для плавающего графика — это обязательное требование этапа.

Дорабатываю сервис плавающего графика, диалоги, календарь (неделя/месяц) и экран «Сегодня».

Expo lint сам поставил ESLint — откатываю лишние зависимости и чиню предупреждения в изменённых файлах.

Исправляю ошибки линтера: диалоги сбрасывают состояние через remount, а не через `useEffect`.

Этап 3 закрыт. Реализованы справочник, программы с версиями и календарное планирование, включая ручную постановку плавающего графика.

## 1. Выполненные функции

- Справочник упражнений и тренажёров (без фото), стартовые 11 упражнений, архив без поломки программ
- Программы: черновик → публикация → одна активная; копия независима; типизированные параметры силы / плавания / вело
- Неизменяемые версии программ со стабильными logical id
- Календарь: неделя и месяц; фиксированный горизонт (~28 дней); плавающий — только вручную
- Перенос, отмена с обязательной причиной, восстановление (в т.ч. на другую дату), пропуски при запуске/возврате из фона
- Журнал событий в карточке тренировки
- «Сегодня» на реальных данных; «Начать тренировку» неактивна до этапа 4
- Вкладки: Сегодня, План, База, Прогресс, ИИ-тренер

## 2. Схема таблиц (миграция 2)

```text
exercises ──┬── exercise_muscles
            └── exercise_equipment ── equipment

programs ── program_versions ── workout_templates ── workout_template_items
                │                      │
                └────── scheduled_workouts ── workout_schedule_events
                           │                        │
                           │              workout_schedule_event_reasons
                           │                        │
                           │              schedule_change_reasons
                           │
                     (этап 4: workout_sessions)

app_data_flags — однократные сиды
```

У `scheduled_workouts` уникальный `schedule_occurrence_key`. Перенос не создаёт новую строку и не освобождает исходный ключ.

## 3. Версионирование программ

Публикация фиксирует снимок дней и параметров. Правки идут в черновик; сохранение/публикация даёт новую версию. Старые версии не меняются. `logical_template_id` / `logical_item_id` сохраняются между версиями. У версии: дата, источник (`manual`/`ai`), комментарий, причина. Перенос/отмена слота версию не создают.

## 4. Автокалендарь

Только для `fixed_weekly` и активной программы. Горизонт = `cycle_length_weeks * 7` или 28 дней. Идемпотентность по ключу слота; отменённые и перенесённые не восстанавливаются. Плавающий график даты сам не создаёт — `scheduleFloatingWorkout` с «Сегодня» или календаря.

## 5. Жизненный цикл запланированной тренировки

`CREATED` → `PLANNED` → перенос (`RESCHEDULED`, статус `PLANNED`, флаг «Перенесена») → `CANCELLED` / `MISSED` / (этап 4: `IN_PROGRESS` → `COMPLETED`). Восстановление: `RESTORED` → `PLANNED`. Исходная дата не перезаписывается.

## 6. История отмен и переносов

События в `workout_schedule_events` (append-only) + снимки причин в `workout_schedule_event_reasons`. Изменение статуса и событие — в одной транзакции. Уточнение причины — новое событие `REASON_UPDATED` (тип зарезервирован).

## 7. Связь с фактическими тренировками (этап 4)

`workout_sessions.scheduled_workout_id` → `scheduled_workouts`. Старт только из `PLANNED`; завершение → `COMPLETED` + события `STARTED`/`COMPLETED`. Пропуск не ставится, если есть активная/завершённая сессия. Позиция плавающей очереди сдвинется после факта.

## 8. Проверки

| Проверка | Результат |
|---|---|
| `npx tsc --noEmit` | OK |
| `npm test` | 36/36 |
| `npx expo lint` | OK |
| `npx expo-doctor` | 20/20 |

## 9. Ограничения этапа

- Нет факта тренировок, подходов, таймера, фото, DeepSeek, бэкапа, UI сравнения версий
- Время слота и `reschedule_count` упрощены (`is_rescheduled`; дата без времени)
- Нет UI обмена датами / «ближайший свободный день» / пользовательских причин (типы в схеме есть)
- Массовое обновление будущих слотов на новую версию программы — не полный UX
- Нулевой факт на «Сегодня» не показывается как «не тренировались»

## 10. Чек-лист на Android

1. Профиль сохраняется после обновления схемы  
2. База: стартовые упражнения, создание/архив  
3. Программа fixed: дни недели → опубликовать → активна → слоты в календаре  
4. Повторный запуск без дублей  
5. Перенос / отмена с причиной / восстановление / история в карточке  
6. Плавающий: «Запланировать» на Сегодня и в календаре; очередь сдвигается по флажку  
7. Календарь: неделя и месяц, статусы по цвету и подписи  
8. Пропуск вчерашней PLANNED после смены даты  
9. Без сети всё локальное работает  
10. «Начать тренировку» неактивна  

К этапу 4 не перехожу — жду вашего подтверждения.

---

**User**

# FitMind AI — корректировка этапа 3 по результатам приёмочного тестирования

Проведено ручное тестирование приложения на физическом Android-устройстве. Выявлены функциональные недостатки и сформированы дополнительные требования.

Перед началом работ изучи SPEC.md, AGENTS.md, ARCHITECTURE.md, ROADMAP.md и фактическую реализацию третьего этапа.

Не переходи к этапу 4 до устранения перечисленных недостатков.

Сначала проанализируй причины выявленных проблем, предоставь план исправления и дождись подтверждения.

Не пересоздавай существующую архитектуру без необходимости. Не удаляй пользовательские данные. Изменения структуры SQLite выполняй через новые миграции.

# Часть I. Исправления текущего функционала

## 1. Единый формат отображения дат

### Выявленная проблема

При создании тренировочной программы дата начала отображается и вводится в неудобном формате.

### Требования

Установить единый пользовательский формат даты во всём приложении:

**ДД-ММ-ГГГГ**

Примеры:

- 04-12-2026
- 09-01-2027
- 25-03-2027

Использовать данный формат во всех пользовательских интерфейсах:

- Дата начала программы.
- Дата окончания программы.
- Даты тренировок.
- Даты в календаре.
- Диалоги переноса тренировок.
- История отмен и переносов.
- История версий программ.
- Даты создания и редактирования записей.
- Фильтры по периоду.
- Будущая история фактических тренировок.
- Будущие отчёты и рекомендации ИИ.
- Будущие физические измерения.

Допускается дополнительное отображение дня недели рядом с датой.

Время отображать в 24-часовом формате ЧЧ:ММ.

### Технические требования

Не изменять стандарт внутреннего хранения дат ради изменения интерфейса.

В SQLite:

- Календарные даты хранить в формате YYYY-MM-DD.
- Временные метки событий хранить в ISO 8601 UTC.
- Часовой пояс календарных событий хранить отдельно.

Создать единый модуль форматирования, разбора и валидации дат.

Все экраны должны использовать общий модуль, а не собственные реализации форматирования.

Не использовать неоднозначный автоматический разбор строк ДД-ММ-ГГГГ средствами JavaScript Date.

Проверять существование введённой даты, включая количество дней в месяце и високосные годы.

Не допускать смещения календарной даты при преобразовании часовых поясов.

## 2. Выбор даты через календарь

### Выявленная проблема

При создании программы отсутствует удобная возможность выбора даты начала через календарь.

### Требования

Во всех полях ввода даты реализовать два способа заполнения:

1. Ручной ввод в формате ДД-ММ-ГГГГ.
2. Выбор даты через календарь.

Создать переиспользуемый компонент DateInput.

Компонент должен содержать:

- Название поля.
- Текущее значение.
- Маску ввода ДД-ММ-ГГГГ.
- Иконку календаря.
- Возможность открытия календаря нажатием на иконку.
- Возможность очистки необязательного поля.
- Сообщение об ошибке при некорректной дате.

При открытии календаря:

- Показывать текущую выбранную дату.
- Если дата отсутствует, показывать сегодняшний день.
- Поддерживать переключение месяцев и годов.
- Использовать русский язык.
- Начинать неделю с понедельника.

Предусмотреть быстрый выбор сегодняшней даты.

При выборе даты в календаре автоматически обновлять текстовое поле.

При корректном ручном вводе автоматически обновлять значение календаря.

Ограничения допустимых дат должны задаваться бизнес-логикой конкретного поля, а не жёстко внутри общего компонента.

Использовать библиотеку выбора даты, совместимую с установленной версией Expo SDK.

Применить компонент ко всем существующим полям дат и использовать его на последующих этапах разработки.

## 3. Синхронизация тренировочной программы с календарём

### Выявленная проблема

После изменения состава или параметров упражнений внутри программы изменения не отражаются в ранее сформированных календарных тренировках.

В частности:

- Добавление нового упражнения.
- Добавление или замена тренажёра.
- Изменение рабочего веса гантелей.
- Изменение количества подходов.
- Изменение повторений.

Необходимо проверить фактическую причину проблемы в существующем коде.

Особое внимание уделить:

- Связям scheduled_workouts с program_versions.
- Связям с workout_templates и workout_template_items.
- Механизму создания новых версий программы.
- Обновлению данных интерфейса после редактирования.
- Актуальности запросов репозиториев и кешированного состояния.

### 3.1. Разделение состояний программы

Предусмотреть следующие понятия:

- Черновик — редактируемое состояние программы.
- Опубликованная версия — неизменяемая версия программы.
- Активная программа — программа, используемая для текущего планирования.
- Архивная программа — программа, не используемая в активном расписании.

Редактирование опубликованной программы должно происходить в черновике.

Пользователь должен видеть наличие неопубликованных изменений.

Предусмотреть действия:

- Сохранить черновик.
- Опубликовать изменения.
- Отменить неопубликованные изменения.

Не создавать новую версию при каждом изменении отдельного поля.

### 3.2. Публикация изменений

После завершения редактирования пользователь должен иметь возможность опубликовать новую версию программы.

При публикации:

1. Провести валидацию программы.
2. Создать новую неизменяемую версию.
3. Определить существующие календарные тренировки, которых касаются изменения.
4. Показать предварительный результат обновления календаря.
5. Получить подтверждение пользователя.
6. Обновить соответствующие календарные тренировки.
7. Сохранить события изменения версии в истории планирования.
8. Обновить интерфейс приложения.

Создание версии и изменение связанных календарных записей выполнять транзакционно.

Если операция завершилась ошибкой, не оставлять программу или календарь в частично обновлённом состоянии.

### 3.3. Диалог публикации

При публикации новой версии показать:

- Текущую версию программы.
- Номер новой версии.
- Краткое описание изменений.
- Количество затронутых тренировочных дней.
- Количество будущих календарных тренировок, которые будут обновлены.

Предусмотреть варианты:

- Обновить все будущие тренировки.
- Обновить тренировки начиная с выбранной даты.
- Обновить только выбранные календарные тренировки.
- Опубликовать версию без изменения существующих календарных тренировок.

По умолчанию предлагать обновление всех ещё не начатых тренировок начиная с текущей даты.

Последний вариант должен сопровождаться пояснением, что уже запланированные тренировки останутся на предыдущей версии.

### 3.4. Правила обновления календаря

Обновлять содержание будущих тренировок при изменении:

- Названия упражнения.
- Состава упражнений.
- Порядка упражнений.
- Выбранного тренажёра.
- Рабочего веса.
- Способа учёта веса.
- Количества подходов.
- Диапазона повторений.
- Времени отдыха.
- Целевого RIR.
- Дистанции плавания.
- Длины бассейна.
- Стиля плавания.
- Продолжительности кардио.
- Сопротивления велотренажёра.
- Других плановых параметров.

Не изменять автоматически:

- Завершённые тренировки.
- Начатые тренировки.
- Отменённые тренировки.
- Пропущенные тренировки.
- Исторические версии программ.
- Причины предыдущих отмен и переносов.

При обновлении будущих тренировок сохранять:

- Идентификатор календарной тренировки.
- Первоначальную дату.
- Текущую дату.
- Время тренировки.
- Историю переносов.
- Пользовательские комментарии.
- Ручные изменения расписания.
- Количество переносов.

Если в будущем будет реализовано индивидуальное изменение состава конкретной календарной тренировки, такие изменения также не должны перезаписываться без подтверждения пользователя.

### 3.5. Добавление и удаление тренировочных дней

При добавлении нового тренировочного дня в опубликованную программу предусмотреть возможность назначить его в календаре.

При удалении тренировочного дня из новой версии программы определить связанные будущие календарные события.

Предложить пользователю:

- Убрать соответствующие будущие события из расписания.
- Заменить их другим тренировочным днём.
- Сохранить их на предыдущей версии программы.

Не удалять исторические данные.

Использовать стабильные логические идентификаторы тренировочных дней и элементов программы для сопоставления версий.

Не сопоставлять упражнения исключительно по названию или позиции в списке.

### 3.6. Обновление интерфейса

После успешной публикации изменения должны сразу отображаться:

- В разделе «План».
- В календаре.
- В карточке запланированной тренировки.
- На экране «Сегодня».
- В предварительном просмотре состава тренировки.

Не должно требоваться принудительное закрытие приложения или его перезапуск.

## 4. Повторная публикация и перепланирование программы

### Выявленная проблема

После первоначальной публикации программы отсутствует удобная возможность повторно опубликовать её или изменить сформированное расписание.

### Требования

Разделить следующие операции:

- Публикация новой версии содержания программы.
- Активация программы.
- Изменение регулярного расписания.
- Перепланирование календарных тренировок.
- Снятие программы с публикации.

Пользователь должен иметь возможность повторно опубликовать ранее созданную программу.

Если содержание программы не изменилось, повторное формирование расписания не должно создавать лишнюю идентичную версию.

### 4.1. Перепланирование календаря

Добавить действие «Перепланировать календарь».

Пользователь должен иметь возможность:

- Изменить дату начала программы.
- Изменить тренировочные дни недели.
- Изменить последовательность тренировок.
- Изменить время проведения тренировок.
- Изменить целевое количество тренировок в неделю.
- Переключиться между фиксированным и плавающим графиками.
- Выбрать дату, начиная с которой применяется новое расписание.

Перед применением изменений показывать:

- Существующее расписание.
- Новое расписание.
- Количество добавляемых тренировок.
- Количество изменяемых тренировок.
- Количество исключаемых из плана тренировок.

При возможности сохранять ранее выполненные ручные переносы.

Если новое расписание конфликтует с ручными изменениями пользователя, предоставить выбор способа разрешения конфликта.

Не создавать дублирующиеся календарные события.

### 4.2. Снятие программы с публикации

Добавить действие «Снять с публикации».

Это действие предназначено в том числе для ситуации, когда пользователь ошибочно разместил программу в календаре.

При снятии с публикации:

- Прекратить автоматическое создание новых календарных тренировок.
- Снять статус активной программы, если она была активна.
- Предложить исключить её будущие запланированные тренировки из расписания.
- Сохранить саму тренировочную программу.
- Сохранить её версии.
- Сохранить историю фактического выполнения.
- Сохранить историю значимых изменений календаря.

После снятия с публикации пользователь должен иметь возможность снова активировать или опубликовать программу с другими датами.

Не требовать ручной отмены каждой будущей тренировки.

## 5. Копирование тренировочных программ

### Выявленная проблема

Отсутствует возможность создать копию существующей программы.

### Требования

Добавить действие «Создать копию».

При копировании переносить:

- Название с добавлением слова «Копия».
- Описание.
- Цели программы.
- Тренировочные дни.
- Порядок тренировочных дней.
- Состав упражнений.
- Порядок упражнений.
- Выбранные тренажёры.
- Рабочие веса.
- Подходы и повторения.
- Параметры кардио.
- Время отдыха.
- Комментарии.
- Настройки регулярного расписания как редактируемый шаблон.

При копировании:

- Создать новую независимую программу.
- Создать новые идентификаторы тренировочных дней и элементов программы.
- Сохранить ссылки на общие записи справочника упражнений и оборудования.
- Начать собственную историю версий с версии №1 при первой публикации.

Не копировать:

- Историю фактических тренировок.
- Историю версий исходной программы.
- Календарные события исходной программы.
- Причины отмен и переносов.
- Статус активности.
- Рекомендации ИИ.
- Текущую позицию плавающего графика.

Новая программа создаётся как неактивный черновик.

После создания копии открыть её для редактирования.

Изменение копии не должно изменять исходную программу.

Копирование должно работать для активных, неактивных и архивных программ.

## 6. Удаление и архивирование программ

### Выявленная проблема

Если программа ошибочно размещена в календаре, пользователь не может удалить её или отменить публикацию.

### Требования

Реализовать три самостоятельные операции:

1. Снятие с публикации.
2. Архивирование.
3. Полное удаление.

### 6.1. Архивирование

Архивирование применяется, когда пользователь больше не планирует использовать программу, но хочет сохранить её историю.

При архивировании:

- Деактивировать программу.
- Прекратить автоматическое планирование.
- Предложить исключить будущие не начатые тренировки из расписания.
- Сохранить программу и её версии.
- Сохранить связанные исторические данные.
- Сохранить возможность восстановления.

Добавить фильтр «Архивные программы».

### 6.2. Полное удаление

Разрешить полное удаление программы, если она не имеет значимой исторической информации.

В частности, разрешить удаление программы, которая:

- Создана ошибочно.
- Не использовалась для фактических тренировок.
- Была ошибочно опубликована в календаре.
- Имеет только автоматически сформированные будущие календарные события без значимых пользовательских изменений.

Само наличие автоматически созданных будущих календарных событий не должно блокировать удаление программы.

При наличии значимой истории, фактических тренировок, персональных причин отмен и переносов либо связанных рекомендаций ИИ блокировать физическое удаление и предлагать архивирование.

Не удалять общие записи упражнений и тренажёров, используемые программой.

### 6.3. Подтверждение удаления

Перед удалением показать:

- Название программы.
- Количество её версий.
- Количество связанных календарных событий.
- Наличие фактических тренировок.
- Наличие значимой истории.
- Какие данные будут удалены.
- Какие данные будут сохранены.

Полное удаление выполнять только после явного подтверждения.

Все связанные изменения выполнять транзакционно.

## 7. Административные изменения календаря

Это требование критически важно для будущей интеграции ИИ.

Различать два вида событий.

### Пользовательское решение не тренироваться

Например:

- Отмена из-за усталости.
- Отмена из-за рабочей занятости.
- Отсутствие мотивации.
- Пропуск тренировки.
- Перенос из-за семейных обстоятельств.

Такие события участвуют в анализе регулярности, восстановления и мотивации.

### Административное изменение расписания

Например:

- Ошибочная публикация программы.
- Снятие программы с публикации.
- Замена активной программы.
- Перестроение календаря.
- Удаление ошибочно созданного расписания.
- Исключение тренировочного дня из новой версии программы.
- Исправление ошибки планирования.

Такие события не должны автоматически считаться отказами от тренировок.

Предусмотреть отдельный статус EXCLUDED_FROM_PLAN или эквивалентный механизм, позволяющий исключить административно отменённые события из расчёта регулярности.

Для значимых сохраняемых административных изменений добавить соответствующие типы событий истории, например:

- PROGRAM_UNPUBLISHED.
- SCHEDULE_REGENERATED.
- EXCLUDED_FROM_PLAN.
- PROGRAM_ARCHIVED.
- ADMINISTRATIVE_CORRECTION.

Не требовать указания причины отсутствия мотивации при исправлении ошибочно опубликованной программы.

Не передавать такие события будущему ИИ как признаки несоблюдения тренировочного режима.

При полном удалении ошибочно созданной программы, для которой отсутствует значимая история, допускается физическое удаление связанных технических записей генерации календаря.

## 8. Интерфейс управления программами

В карточке программы добавить контекстное меню.

Предусмотреть следующие действия в зависимости от текущего состояния:

- Открыть.
- Редактировать.
- Опубликовать.
- Опубликовать изменения.
- Активировать.
- Перепланировать календарь.
- Создать копию.
- История версий.
- Снять с публикации.
- Архивировать.
- Восстановить.
- Удалить.

Не отображать действия, недоступные для текущего состояния программы, либо отображать их с понятным объяснением ограничения.

На карточке программы отображать:

- Название.
- Текущую версию.
- Статус активности.
- Дату начала.
- Тип графика.
- Количество тренировочных дней.
- Количество будущих запланированных тренировок.
- Наличие неопубликованных изменений.

Не использовать одинаковый текст кнопки для разных по смыслу операций.

# Часть II. Расширение SPEC.md для будущего этапа интеграции ИИ

На текущем этапе функционал DeepSeek не реализовывать.

Необходимо дополнить SPEC.md, ARCHITECTURE.md и ROADMAP.md следующими требованиями.

Реализацию запланировать на этапе интеграции DeepSeek.

## 9. ИИ-помощник при создании карточки упражнения

### 9.1. Цель

Снизить трудозатраты пользователя при создании справочника упражнений и тренажёров.

ИИ должен помогать заполнять карточки, классифицировать упражнения, описывать технику выполнения и определять необходимые параметры учёта нагрузки.

В разделе «База» предусмотреть два способа создания упражнения:

- Создать вручную.
- Создать с помощью ИИ.

В существующей карточке упражнения предусмотреть действие «Дополнить с помощью ИИ».

### 9.2. Способы передачи исходных данных

Пользователь может предоставить ИИ:

- Название упражнения.
- Название тренажёра.
- Произвольное текстовое описание.
- Фотографию тренажёра.
- Фотографию инструкции тренажёра.
- Фотографию упражнения.
- Несколько фотографий.
- Комбинацию текста и фотографий.

Примеры запросов:

«Жим гантелей на горизонтальной скамье».

«Тренажёр, на котором я сижу и тяну рукоятки сверху к груди».

«Определи упражнение по фотографии тренажёра».

«На фотографии инструкция по настройке тренажёра. Помоги заполнить карточку оборудования».

### 9.3. Заполнение карточки упражнения

На основании предоставленной информации ИИ должен предложить:

- Название упражнения на русском языке.
- Альтернативные названия.
- Название на английском языке — необязательно.
- Категорию упражнения.
- Тип тренировочной нагрузки.
- Тип оборудования.
- Основные мышечные группы.
- Дополнительные мышечные группы.
- Описание исходного положения.
- Пошаговое описание техники.
- Рекомендации по дыханию.
- Типичные ошибки выполнения.
- Общие меры предосторожности.
- Способ учёта нагрузки.
- Необходимые измеряемые параметры.
- Рекомендуемый диапазон времени отдыха — при достаточности данных.
- Необходимость выбора конкретного тренажёра.
- Признак одностороннего или двустороннего упражнения.
- Уровень уверенности.
- Необходимые уточняющие вопросы.

ИИ не должен автоматически устанавливать персональный рабочий вес на основании одного названия или фотографии упражнения.

Если для заполнения поля недостаточно информации, оставить его незаполненным.

### 9.4. Заполнение карточки тренажёра

Предусмотреть отдельное действие «Добавить тренажёр с помощью ИИ».

ИИ должен иметь возможность предложить:

- Название тренажёра.
- Тип тренажёра.
- Производителя и модель, если они достоверно определяются.
- Назначение тренажёра.
- Упражнения, которые можно на нём выполнять.
- Основные мышечные группы.
- Описание регулировок.
- Возможные настройки сиденья.
- Возможные настройки спинки.
- Возможные настройки рукояток.
- Способ изменения нагрузки.
- Видимый диапазон весов.
- Видимый шаг изменения веса.
- Инструкцию по безопасному использованию.
- Комментарии.

Не придумывать производителя, модель, параметры весов или положения регулировок, если они не определяются из предоставленных данных.

Персональные настройки тренажёра должны подтверждаться пользователем.

Если упражнение уже существует в справочнике, предложить связать новый тренажёр с существующим упражнением вместо создания дубликата.

### 9.5. Поиск дублирующихся упражнений

Перед созданием карточки выполнить поиск в локальном справочнике.

Учитывать:

- Основное название.
- Альтернативные названия.
- Категорию.
- Тип оборудования.
- Мышечные группы.
- Связанные тренажёры.

Если обнаружены похожие упражнения, показать пользователю варианты:

- Использовать существующее упражнение.
- Дополнить существующую карточку.
- Создать отдельное упражнение.
- Создать новый тренажёр и связать его с существующим упражнением.

Не объединять упражнения автоматически без подтверждения.

### 9.6. Предварительный просмотр результата ИИ

После получения ответа DeepSeek открыть предварительно заполненную карточку.

Для каждого поля пользователь должен иметь возможность:

- Принять предложенное значение.
- Изменить значение.
- Очистить значение.
- Отклонить предложение.

Добавить действия:

- Принять все предложенные значения.
- Заполнить только пустые поля.
- Уточнить информацию у ИИ.
- Повторить анализ.
- Отменить.

При редактировании существующей карточки отображать текущие значения и предлагаемые изменения.

По умолчанию не перезаписывать ранее заполненные пользователем поля.

Сохранение карточки выполнять только после явного подтверждения.

### 9.7. Структурированный ответ ИИ

Использовать структурированный JSON-ответ и строгую Zod-валидацию.

Предусмотреть отдельные схемы:

- AiExerciseDraft.
- AiEquipmentDraft.
- AiExerciseClassification.
- AiFieldSuggestion.

Для предложенных полей предусмотреть:

- Значение.
- Уровень уверенности: low, medium, high.
- Краткое обоснование.
- Источник информации: текст пользователя, фотография, видимая инструкция или общие знания модели.
- Признак необходимости подтверждения.

Мышечные группы, категории и типы оборудования должны сопоставляться с существующими идентификаторами локальных справочников.

Не позволять ИИ произвольно создавать новые системные категории.

При невозможности однозначного сопоставления предложить пользователю выбрать соответствующее значение.

### 9.8. Работа с фотографиями

Фотографии упражнений и оборудования хранятся локально.

Перед отправкой фотографии внешнему ИИ:

- Получить явное согласие пользователя.
- Показать, какие фотографии будут переданы.
- Удалить метаданные геолокации.
- Уменьшить размер изображения.
- Предоставить возможность исключить фотографии из запроса.

Не отправлять фотографии автоматически при каждом обращении к карточке упражнения.

Перед реализацией проверить актуальные возможности DeepSeek API и выбранной модели по официальной документации.

Если используемая модель поддерживает изображения, реализовать передачу фотографий согласно официальному API.

Если выбранная модель не поддерживает изображения, сохранить возможность заполнения карточки по текстовому описанию.

Дополнительно можно предусмотреть локальное распознавание текста с фотографий инструкций тренажёров с последующей передачей распознанного текста в DeepSeek.

Не подключать дополнительные платные внешние сервисы без согласования.

### 9.9. Безопасность рекомендаций

ИИ не должен:

- Выдавать предполагаемое название тренажёра за достоверно определённое.
- Гарантировать безопасность упражнения по одной фотографии.
- Ставить медицинские диагнозы.
- Выдумывать характеристики оборудования.
- Игнорировать ограничения профиля пользователя.
- Автоматически изменять тренировочную программу при создании карточки.
- Автоматически добавлять созданное упражнение в программу.

Если упражнение противоречит ограничениям пользователя, показать соответствующее предупреждение.

Описание техники должно быть информационной подсказкой, а не подтверждением правильности фактического выполнения упражнения.

### 9.10. История ИИ-заполнения

Предусмотреть сохранение:

- Даты запроса.
- Использованной модели.
- Типа предоставленных исходных данных.
- Предложенных значений.
- Принятых значений.
- Отклонённых значений.
- Ручных корректировок пользователя.
- Оценочного расхода токенов.

История не должна содержать API-ключ.

Не дублировать фотографии без необходимости.

# Часть III. Тестирование исправлений

## 10. Проверка формата дат

Проверить:

- Отображение дат в формате ДД-ММ-ГГГГ.
- Ручной ввод даты.
- Выбор даты через календарь.
- Синхронизацию ручного ввода и календаря.
- Проверку несуществующих дат.
- Проверку високосных годов.
- Сохранение даты после перезапуска.
- Отсутствие смещения даты при изменении часового пояса.
- Единообразие отображения дат во всех существующих разделах.

## 11. Проверка обновления программы и календаря

Создать программу с несколькими тренировочными днями.

Опубликовать программу и сформировать календарь.

Затем последовательно:

1. Добавить упражнение.
2. Изменить рабочий вес гантелей.
3. Изменить количество подходов.
4. Добавить или заменить тренажёр.
5. Изменить порядок упражнений.
6. Изменить параметры плавания.
7. Опубликовать новую версию.
8. Проверить все затронутые будущие календарные тренировки.
9. Проверить экран «Сегодня».
10. Проверить сохранность предыдущей версии.

Дополнительно проверить:

- Перенос тренировки до публикации новой версии.
- Сохранение перенесённой даты после обновления программы.
- Сохранение истории переносов.
- Отсутствие изменений отменённых и пропущенных тренировок.
- Повторную публикацию без создания дублей.
- Публикацию изменений с выбранной даты.
- Корректную обработку удалённого тренировочного дня.
- Отсутствие частично обновлённых данных при ошибке транзакции.

## 12. Проверка управления программами

Проверить:

- Создание копии активной программы.
- Независимость исходной программы и копии.
- Отсутствие календарных событий у новой копии.
- Отсутствие автоматической активации копии.
- Повторную публикацию программы.
- Перепланирование даты начала.
- Изменение дней недели.
- Снятие программы с публикации.
- Повторную активацию.
- Архивирование.
- Восстановление из архива.
- Удаление ошибочно опубликованной неиспользованной программы.
- Защиту программы с историческими данными от полного удаления.
- Сохранность общего справочника упражнений.
- Отсутствие дублей в календаре.
- Исключение административных изменений из статистики отказов.

## 13. Регрессионное тестирование

Убедиться, что исправления не нарушили:

- Профиль пользователя.
- Справочник упражнений.
- Справочник тренажёров.
- Создание программ.
- Редактирование программ.
- Фиксированный график.
- Плавающий график.
- Перенос тренировок.
- Отмену тренировок.
- Справочник причин.
- Историю календарных событий.
- Работу без интернета.
- Сохранность данных после перезапуска приложения.

Выполнить доступные автоматизированные тесты, проверку TypeScript, линтер и expo-doctor.

Добавить автоматизированные тесты для выявленных дефектов.

# Часть IV. Завершение корректировок

## 14. Документация

Обновить:

- SPEC.md.
- ARCHITECTURE.md.
- ROADMAP.md.
- README.md.
- CHANGELOG.md.

В ROADMAP отдельно зафиксировать будущую функциональность:

- ИИ-помощник по заполнению карточек упражнений.
- ИИ-помощник по заполнению карточек тренажёров.
- Анализ фотографий оборудования при наличии поддержки выбранной моделью.
- Поиск дубликатов с помощью локальных данных и ИИ.
- Структурированные предложения ИИ по заполнению отдельных полей.

Не считать эти функции реализованными на третьем этапе.

## 15. Итоговый отчёт

После реализации предоставить:

1. Установленные причины первоначальных ошибок.
2. Описание исправлений.
3. Перечень изменённых файлов.
4. Описание новых миграций SQLite.
5. Описание жизненного цикла программы.
6. Описание механизма синхронизации календаря.
7. Результаты фактически выполненных проверок.
8. Известные ограничения.
9. Чек-лист ручного тестирования на Android.
10. Перечень требований к будущей интеграции ИИ, добавленных в документацию.

Не переходить к этапу 4 без успешной приёмки исправлений пользователем.



---

**Grok Build**

Сначала разберу причины по коду и документации, затем дам план исправлений без реализации.

---

**User**

Implement the plan as specified, it is attached for your reference. Do NOT edit the plan file itself.

To-do's from the plan have already been created. Do not create them again. Mark them as in_progress as you work, starting with the first one. Don't stop until you have completed all the to-dos.

---

**Grok Build**

Приступаю к корректировке этапа 3: сначала модуль дат и `DateInput`.

Обновляю FormField и правлю DateInput, параллельно готовлю миграцию 003.

Пишу сервисы публикации с синхронизацией и управления программами.

Корректировка этапа 3 по приёмке завершена (версия **0.3.1**). К этапу 4 не перехожу.

## 1. Причины первоначальных ошибок

- Даты показывались и вводились как `ГГГГ-ММ-ДД` / длинный `Intl`, без пикера.
- После правок программы слоты календаря оставались на старых `program_version_id` / `template_id`: публикация только создавала черновик→версию и дописывала горизонт, но не обновляла уже созданные `PLANNED`.
- Не было копии программы, снятия с публикации, перепланирования, архива/удаления и меню управления.
- Ошибочную публикацию нельзя было отличить от отказа тренироваться (`CANCELLED`/`MISSED`).

## 2. Исправления

- Единый модуль `display-date` + `DateInput` (ДД-ММ-ГГГГ + календарь).
- Публикация с диалогом и синхронизацией будущих слотов.
- Копия, unpublish, перепланирование, архив, удаление (с защитой истории).
- Статус `EXCLUDED_FROM_PLAN` и admin-события; они не входят в счётчики отказов.

## 3. Ключевые изменённые/новые файлы

- `src/utils/display-date.ts`, `src/components/date-input.tsx`
- `src/database/migrations/003_schedule_admin_and_timezone.ts`, `src/database/migrate.ts`
- `src/features/programs/publish-with-sync.ts`, `program-admin.ts`
- `src/components/program-list-panel.tsx`, `program-editor.tsx`, `publish-sync-dialog.tsx`, `schedule-dialogs.tsx`
- `src/domain/schedule/constants.ts`, репозиторий `scheduled-workouts`, UI «Сегодня»/календарь/карточка
- `spec.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `README.md`, `CHANGELOG.md`
- тесты: `display-date-test.ts`, обновлены migrate/schedule

## 4. Миграция SQLite 3

- `scheduled_workouts.status` + `EXCLUDED_FROM_PLAN`
- `timezone` (по умолчанию `local`)
- новые типы событий: `PROGRAM_UNPUBLISHED`, `SCHEDULE_REGENERATED`, `EXCLUDED_FROM_PLAN`, `PROGRAM_ARCHIVED`, `ADMINISTRATIVE_CORRECTION`  
Профиль и данные пользователя сохраняются.

## 5. Жизненный цикл программы

Черновик → «Опубликовать / Опубликовать изменения» (с синка календаря) → активна (одна) → правки снова в черновике → опционально «Отменить черновик». Также: копия, перепланирование, снятие с публикации, архив/восстановление, удаление без значимой истории.

## 6. Синхронизация календаря

При публикации: выбор режима (все будущие с сегодня / с даты / только публикация). Для `PLANNED` обновляются `program_version_id` + `template_id` по `logical_template_id`; событие `PROGRAM_VERSION_UPDATED`. Удалённые дни → `EXCLUDED_FROM_PLAN`. Транзакция; даты/переносы/история слота сохраняются.

## 7. Проверки

| Проверка | Результат |
|---|---|
| `tsc --noEmit` | OK |
| `npm test` | 44/44 |
| `expo lint` | OK |
| `expo-doctor` | 20/20 |

## 8. Ограничения

- Нет UI выбора конкретных слотов по id и замены удалённого дня другим (действие по умолчанию — exclude).
- Время слота по-прежнему не хранится отдельно (только дата + timezone).
- ИИ-карточки, фото, факт тренировок — не реализованы.
- Полный diff версий — краткий список в диалоге публикации.

## 9. Чек-лист на Android

1. Дата старта: ввод `04-12-2026` и выбор из календаря.  
2. Программа → упражнения → **Опубликовать изменения** → обновить будущие → состав на «Сегодня»/в календаре новый.  
3. Перенос до публикации → после синка дата переноса на месте.  
4. Отмена/пропуск не меняются при публикации.  
5. Копия: «… Копия», без слотов, неактивна.  
6. Снять с публикации / архив → будущие слоты «Исключена из плана», не как отмена.  
7. Удаление ошибочной программы без истории.  
8. Перепланирование даты старта.  
9. Плавающий график + DateInput.  
10. Перезапуск: даты и план на месте, офлайн.

## 10. ИИ в документации (не реализовано)

В `spec.md` §24.5 и `ROADMAP` этап 6: ИИ-создание/дополнение упражнений и тренажёров, фото при поддержке модели, дубликаты, структурированные предложения полей.

После вашей приёмки этих правок можно обсуждать этап 4.

---

**User**

При снятии с публикации или при попытке переопубликовать получаю вот такую ошибку 

---

**Grok Build**

Ошибка из‑за вложенных транзакций SQLite — ищу и убираю вложенные `withTransactionAsync` в сценариях снятия с публикации и повторной публикации.

Причина: `insertScheduleEvent` открывает свою транзакцию внутри уже открытой (снятие с публикации / публикация). Убираю вложенную транзакцию.

Ошибка шла из вложенных транзакций SQLite.

При снятии с публикации / публикации уже открывалась транзакция, а запись события в журнал (`insertScheduleEvent`) пыталась открыть ещё одну — отсюда `cannot start a transaction within a transaction`.

Вложенный `BEGIN` убран: события пишутся внутри внешней транзакции вызывающего кода.

Перезагрузите приложение в Expo Go и снова попробуйте «Снять с публикации» или «Опубликовать изменения».

---

**User**

Приперепланировании выдало вот такое не понятное предупреждение

---

**Grok Build**

Сообщение действительно запутанное; проверяю логику перепланирования — похоже, новые слоты не создаются из‑за занятых ключей исключённых тренировок.

Ключи исключённых слотов блокируют создание новых. При перепланировании буду освобождать ключи и сделаю понятное сообщение.

То сообщение было и непонятным, и по сути неверным.

Что происходило: при перепланировании старые слоты помечались как «исключённые», но их ключи оставались в базе. Новые тренировки из‑за этого не создавались, а текст «исключено 0» выглядел как ошибка.

Что сделано:
- при перепланировании технические будущие слоты удаляются и календарь строится заново;
- ручные переносы сохраняются;
- сообщение обычным языком, например: «Календарь обновлён: запланировано N тренировок» или «Тренировки появятся с даты старта …».

У вас старт **07-12-2026** — до этой даты слоты намеренно не создаются. После перезагрузки снова нажмите «Перепланировать календарь»: должно появиться понятное пояснение, а с 7 декабря — тренировки в календаре.

---

**User**

При создании копии программы не могу переименовать программу. При планировании в календарь нет количества дней, котрые будет длиться программа

---

**Grok Build**

Проверяю, где можно переименовать программу и как задаётся длительность при планировании.

Добавляю переименование программы и поле длительности (в днях) при планировании.

Исправлено: у копии можно задать название, при планировании — длительность в днях.

### Что сделано
1. **Переименование** — в карточке программы поля «Название», «Дата старта», «Длительность…» и кнопка «Сохранить название и сроки» (после «Создать копию» открывается эта карточка).
2. **Длительность в днях** — при создании, в редакторе и при «Перепланировать календарь»; календарь заполняется на это число дней (миграция 4, поле `duration_days`).

### Файлы
Редактор и список программ, `update-program-meta`, схема/репозиторий/горизонт, тесты, CHANGELOG / ARCHITECTURE / README.

### Проверки
`tsc`, lint, 44 теста — ок.

### На телефоне
1. Перезапустите приложение (чтобы применилась миграция 4).
2. **План → программа → Создать копию** → смените название → «Сохранить название и сроки».
3. Создайте программу или откройте «Перепланировать календарь» — укажите, например, `42` дня — в списке должно быть «длится 42 дн.», слоты — на этот горизонт.

Если всё ок — можно переходить к следующему этапу.

---

**User**

Если снять с публикации, а затем активировать программу, то в календаре она отразиться очень странно (скриншоты). По идее активность должна перепланировать календарь, либо должна быть подсказка, что для включения в график требуется перпланировать календарь
Отметь в списке цветами активные - зеленой отметкой, заврешенные - желтой отметкой, не активные - красной отметкой программы, чтобы визуально ориентриоваться

---

**Grok Build**

Разберусь с логикой снятия с публикации и активации, затем добавлю цветные отметки в списке программ.

При активации буду очищать «Искл.» и заново строить календарь; в списке добавлю цветные отметки.

Исправлено. После снятия с публикации слоты оставались «Искл.» и блокировали даты — при активации календарь теперь перестраивается.

### Что сделано
1. **Активация** очищает будущие «Искл.» и заново заполняет календарь; показывается сообщение, сколько слотов восстановлено.
2. Если исключения уже есть у **активной** программы — жёлтая подсказка и пункт **«Восстановить календарь»** (или «Перепланировать»).
3. **Цветные точки** в списке: зелёная — активная, жёлтая — завершена (срок прошёл), красная — неактивная.

### На телефоне (ваша «Моя тестовая»)
1. Перезагрузите приложение.
2. **План → Действия → Восстановить календарь** (раз программа уже активная и в календаре «Искл.»).
3. Либо снимите с публикации снова и нажмите **Активировать** — календарь должен заполнить плановые дни вместо «Искл.».
4. В списке у активной программы — зелёная точка слева от названия.

---

**User**

Если в программе есть не опубликованные изменения, то отмечать в списке восклицательным знаком такую программу

---

**Grok Build**

Добавлю восклицательный знак у программ с неопубликованным черновиком.

В списке у такой программы справа от названия жёлтый **!** и подпись «неопубликованные изменения» (или «черновик не опубликован», если ещё ни разу не публиковали).

Проверьте на телефоне: откройте программу, измените день без публикации — в списке должен появиться **!**.

---

**User**

В карточке дня историю изменения можно свернуть по умолчанию

---

**Grok Build**

Готово. В карточке дня блок «История изменений» свёрнут; нажмите «развернуть», чтобы открыть список событий.

