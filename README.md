# VacancyFinder

Локальная система массового поиска вакансий и автоматического отбора подходящих
под ваши резюме. Источник данных — hh.ru (официальное API в приоритете, Playwright —
для сценариев, недоступных через API).

## Возможности (целевые)

- Хранение резюме и их «профилей» (навыки, грейд, ожидания по зарплате и формату работы).
- Массовый сбор вакансий по настраиваемым поисковым профилям с дедупликацией.
- Автоматическая оценка соответствия «вакансия ↔ резюме» с объяснением решения.
- Панель управления: вакансии, шорт-лист, история прогонов парсинга, настройки.

## Стек

| Слой | Технологии |
| --- | --- |
| Панель | React, TypeScript, Vite |
| Сервер | Node.js 22+, TypeScript, Express 4 |
| Парсинг | Playwright, API hh.ru |
| Хранилище | SQLite (WAL), `node:sqlite`, SQL-миграции вручную |

Подробнее — [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md),
[`docs/ADR/0001-stack-and-monorepo.md`](docs/ADR/0001-stack-and-monorepo.md) и
[`docs/ADR/0002-express-node-sqlite.md`](docs/ADR/0002-express-node-sqlite.md).

## Структура репозитория

```text
VacancyFinder/
├── AGENTS.md      # инструкции для ИИ-агентов и разработчиков
├── docs/          # архитектура, конвенции, модель данных, парсинг, матчинг, roadmap
├── panel/         # React-панель управления
├── server/        # Node.js API, парсер, планировщик
├── shared/        # общие типы API
└── data/          # файлы SQLite и артефакты прогонов (не коммитятся)
```

## Запуск

```bash
npm install
cp server/.env.example server/.env
npm run db:migrate
npm run dev
```

Панель по умолчанию — `http://localhost:5173`, API — `http://localhost:3000`.

## Документация

| Документ | Содержание |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | Мастер-инструкции: правила, поток работы, Definition of Done |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Компоненты, потоки данных, конфигурация |
| [`docs/CONVENTIONS.md`](docs/CONVENTIONS.md) | Стиль кода, именование, git, тесты |
| [`docs/DATA-MODEL.md`](docs/DATA-MODEL.md) | Схема SQLite и правила миграций |
| [`docs/HH-PARSING.md`](docs/HH-PARSING.md) | Правила и лимиты сбора вакансий |
| [`docs/MATCHING.md`](docs/MATCHING.md) | Алгоритм отбора подходящих вакансий |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Фазы разработки и критерии готовности |

## Статус

Проект на этапе проектирования: документация и контракты описаны, реализация начинается
с Фазы 0 в [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Правовые ограничения

Проект предназначен для личного использования. Сбор данных выполняется с соблюдением
правил hh.ru и требований к персональным данным — см.
[`docs/HH-PARSING.md`](docs/HH-PARSING.md), раздел «Правовые и этические ограничения».
