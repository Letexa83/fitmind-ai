# Сопоставление fitmind_catalog_v1 → схема FitMind AI (4.4.1)

| Исходное поле | Целевое поле | Правило | Ограничения |
|---|---|---|---|
| `exercises.key` | `exercises.catalog_key` | Идемпотентный upsert | Не перезаписывать по одному только `name` |
| `name` | `exercises.name` | Как есть, ≤200 | — |
| `description` + `technique` | `technique_description` | Склейка абзацев | Длина ≤4000 |
| `precautions` / `contraindications_note` / `notes` / aliases / places / alternatives | `technique_notes` | Склейка справочных примечаний | Длина ≤2000; aliases не в отдельном поле |
| `load_kind` | `load_kind` | strength/swimming/bike/treadmill | Иные значения → skip |
| `category_hint` (мышцы) | — | Не enum приложения | Категория выводится из оборудования/load_kind |
| `primary_muscles` / `secondary_muscles` | `exercise_muscles` | Маппинг русских ярлыков → id; первая primary, остальные secondary | Ровно одна primary в модели; часть тонких мышц сворачивается (дельты→shoulders) |
| `icon_hint` | `icon_key` | Таблица hint→реестр 4.4 | Неизвестные → suggested/default |
| `weight_mode_hint` | `dumbbell_weight_mode` | Только при category=dumbbells | Иные режимы не в колонке |
| `recommended_params.rest_seconds` | `recommended_rest_seconds` | Если 0…3600 | sets/reps/weight не создают программу/факт |
| `equipment_*_keys` | `exercise_equipment` | required+optional → связи; alternatives → текст в notes | Нет ролей required/optional/alt в SQLite |
| `compatible_place_keys` | текст в notes | Места не сущности | Таблицы `gyms`/places нет |
| `difficulty_hint` | текст в notes | Нет колонки сложности | — |
| `photos` | — | Пусто | Не качаем из сети |
| `equipment.key` | `equipment.catalog_key` | Upsert (миграция 013) | — |
| `equipment.name/description/notes` | name + comments | Пометка «Шаблон каталога» | manufacturer/model/веса не выдумываем |
| `places.*` | не импортируется | Отчёт | Нет модели мест |

## Band/эспандер

`band_row`, `band_pullapart` импортируются как `bodyweight` strength: регистрация подходов с `BODYWEIGHT` и `weightKg=null` уже поддерживается (тоннаж «—»).
