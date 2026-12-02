<div align="center">

<img src="src/public/icons/icon-128.png" alt="DashFlow Logo" width="96" height="96" style="border-radius: 22px; margin-bottom: 12px;" />

# DashFlow

**Современный, адаптивный и расширяемый дашборд новой вкладки для браузера**  
*React 19, TypeScript, Tailwind CSS 4 и WXT (Chrome Manifest V3 & Firefox `.xpi`)*

[![Version](https://img.shields.io/badge/version-4.3.0-f0a830.svg?style=flat-square)](docs/CHANGELOG.md)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-green.svg?style=flat-square)](LICENSE)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest_V3-orange.svg?style=flat-square)](wxt.config.ts)
[![Firefox XPI](https://img.shields.io/badge/Firefox-Gecko_XPI-FF7139.svg?style=flat-square&logo=firefox-browser&logoColor=white)](wxt.config.ts)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg?style=flat-square&logo=typescript&logoColor=white)](tsconfig.json)
[![React 19](https://img.shields.io/badge/React-19.0-61dafb.svg?style=flat-square&logo=react&logoColor=black)](package.json)
[![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4.0-38bdf8.svg?style=flat-square&logo=tailwindcss&logoColor=white)](src/styles/globals.css)
[![Tests](https://img.shields.io/badge/Tests-949_Passed-success.svg?style=flat-square)](tests/)

[Возможности](#-основные-возможности) •
[Каталог виджетов](#-встроенные-виджеты) •
[Быстрый старт](#-быстрый-старт) •
[Разработка](#-разработка) •
[Горячие клавиши](#-горячие-клавиши) •
[Документация](#-документация-и-эксплуатация)

</div>

---

## 🌟 Основные возможности

- **🎨 Tactical Precision UI и локальные шрифты:**
  - Графитовая палитра по умолчанию `tactical-dark` (`#0B0E13`, `#141A23`, янтарь `#F0A830`) + 9 дополнительных пресетов (включая `neutral-dark`), 3 шкалы скруглений (`sharp`, `soft`, `round`) и строгий контраст WCAG 2.1 AA/AAA.
  - Полностью локальные шрифты с поддержкой кириллицы без обращений к внешним CDN: **Sofia Sans** (по умолчанию), **Inter**, **Jura**, **IBM Plex Mono** (`tabular-nums` для часов и таймеров) и **System UI**.
- **✅ Единый модуль задач + 6 внешних трекеров:**
  - Переключение видов прямо в виджете: **Список**, **Канбан-доска**, **По срокам**, **Компакт**.
  - Полная автономная работа локально (IndexedDB `Item`) + подключение **Linear**, **Jira**, **Notion**, **Trello**, **Asana** и **YouGile** (напрямую из расширения с заложенным контрактом транспорта под DashFlow Hub).
- **📅 Расписание дня/недели и напоминания с Google / Apple Calendar:**
  - Почасовой таймлайн дня с маркером текущего времени «сейчас», адаптивная 7-дневная сетка недели и быстрое добавление событий.
  - Виджет **«Напоминания»** с отсрочкой, пресетами времени и синхронизацией с **Google Calendar** и **Apple iCloud Calendar** (автоматическая поддержка `webcal://` → `https://`).
- **🔔 Центр уведомлений (задел под OpenStream Nexus):**
  - Встроенный виджет уведомлений с фильтрами (`Все`, `Новые`, `Nexus`), отметкой прочтения и готовым контрактом транспорта (`none` / `websocket` / `webhook` / `sse` / `hub`).
- **📰 Умный RSS-ридер:**
  - 7 режимов сортировки: **Сначала новые**, **Горячее (Trending)**, **По популярности** (голоса/просмотры/комментарии), **Смешать источники** (round-robin), **Непрочитанные сверху**, **Сначала старые**, **По источнику**.
  - Извлечение метрик вовлечённости (`Points`, `Comments`, `Views`), пресет `hnrss.org/frontpage` для Hacker News, экспорт/импорт OPML.
- **🔖 Продвинутый виджет закладок:**
  - Модальное окно добавления и редактирования с живым превью, 4 режимами иконки (**Авто-фавикон**, **Картинка / загрузка файла**, **Эмодзи**, **Буква**), выбором цвета фона, заметками, открытием по клику колёсиком мыши (`auxclick`) и Drag & Drop переупорядочиванием.
- **🧘 Пространства, режимы и фокус:**
  - Несколько рабочих пространств (Spaces) с индивидуальными обоями и Hero-настройками, режимы **Zen / Modular / Canvas**, процедурный **Ambient Audio Engine** (Web Audio API) и командная палитра `Ctrl + K`.
- **🛡️ Безопасность и приватность:**
  - Необязательные права браузера (`optional_permissions` / `optional_host_permissions`), изолированная песочница `iframe`, валидация URL и локальное хранение без сторонней телеметрии.
- **🔌 Необязательный DashFlow Hub (`0.3.0`):**
  - Локальный сервер для синхронизации `Item`, MCP-инструментов (11 tools) для ИИ-агентов, коннекторов GitHub / Telegram / Email IMAP / ICS и виджета `NexusChatWidget`.

---

## 📦 Встроенные виджеты

В DashFlow включён **21 встроенный виджет** с ленивой загрузкой (`React.lazy` / `load: () => import(...)`):

| Виджет | ID | Категория | Описание |
| :--- | :--- | :--- | :--- |
| **Часы** | `clock` | `utilities` | Цифровые часы, часовые пояса, формат 12/24ч и `tabular-nums` |
| **Поиск** | `search` | `utilities` | Мультипоисковая строка (Google, Yandex, DuckDuckGo, GitHub, Perplexity и др.) |
| **Приветствие** | `greeting` | `hero` | Контекстное приветствие по времени суток и пользовательский статус |
| **Прогресс года** | `yearProgress` | `hero` | Прогресс дня, недели, месяца, квартала и года |
| **Погода** | `weather` | `utilities` | Почасовой прогноз на 24ч, 7-дневные термо-бары, атмосферные метрики (Open-Meteo) |
| **Задачи и привычки** | `todo` | `productivity` | 4 вида (Список / Канбан / По срокам / Компакт), трекер привычек и 6 внешних трекеров |
| **Входящие** | `inbox` | `productivity` | Быстрый захват и разбор входящих `Item` с клавиатурными шорткатами |
| **Канбан-доски** | `kanban` | `productivity` | Полноценные доски с колонками, WIP-лимитами и виртуализацией списков |
| **Дайджест** | `digest` | `news` | Утренний выпуск из локального кеша новостей и задач |
| **Повестка и расписание** | `agenda` | `productivity` | Почасовой таймлайн дня, 7-дневная сетка недели, Google и Apple Calendar |
| **Напоминания** | `reminders` | `productivity` | Напоминания с отсрочкой, пресетами времени и событиями календаря |
| **Уведомления** | `notifications` | `productivity` | Центр уведомлений с фильтрами и контрактом транспорта под OpenStream Nexus |
| **Заметки** | `notes` | `productivity` | Markdown-блокнот с предпросмотром и выбором гарнитуры |
| **Быстрые ссылки** | `quickLinks` | `productivity` | Компактные плитки избранных сайтов с авто-фавиконками |
| **Закладки** | `bookmarks` | `productivity` | Папки Chrome и пользовательские папки, модалка с кастомными иконками и Drag & Drop |
| **Веб-фрейм** | `iframe` | `entertainment` | Безопасное встраивание веб-страниц в песочнице |
| **Помодоро** | `pomodoro` | `productivity` | Таймер фокуса с циклом сессий и звуковым колоколом Web Audio API |
| **Цитаты** | `quotes` | `entertainment` | Цитаты с копированием в 1 клик и автообновлением |
| **Системный монитор** | `systemMonitor` | `developer` | Память JS Heap, батарея, статус сети и открытые вкладки |
| **RSS Ридер** | `rssReader` | `news` | Единая лента / вкладки / категории, 7 режимов сортировки, метрики популярности, OPML |
| **Nexus Chat** | `nexusChat` | `productivity` | Быстрый ИИ-чат с подключением к OpenStream Nexus / DashFlow Hub |

---

## 🚀 Быстрый старт

### Установка в Chrome / Chromium
1. Соберите расширение командой `npm run build:chrome` (или распакуйте `.output/dashflow-4.3.0-chrome.zip`).
2. Откройте `chrome://extensions/` и включите **«Режим разработчика»**.
3. Нажмите **«Загрузить распакованное расширение»** и выберите `.output/chrome-mv3`.

### Установка в Firefox (`.xpi`)
1. Соберите пакет командой `npm run zip:firefox:xpi` — файл появится в `.output/dashflow-4.3.0-firefox.xpi`.
2. **Временная установка (обычный Firefox):** откройте `about:debugging#/runtime/this-firefox` → **«Загрузить временное дополнение…»** → выберите `.xpi`.
3. **Постоянная установка (Firefox Developer Edition / Nightly / ESR / Zen / LibreWolf):** установите `xpinstall.signatures.required = false` в `about:config` и перетащите `.xpi` в окно браузера.

---

## 💻 Разработка

### Требования
- **Node.js:** `>= 22.22.2`
- **npm:** `>= 10.0.0`

### Основные команды

```bash
# Установка зависимостей
npm install

# Режим разработки с HMR (Chrome / Firefox)
npm run dev
npm run dev:firefox

# Проверка типов, линтер и тесты (Vitest)
npm run compile
npm run lint
npm test

# Сборка production-бандлов (Chrome & Firefox)
npm run build:all

# Упаковка релизных архивов (Chrome ZIP, Firefox ZIP + sources, Firefox XPI)
npm run zip:all
npm run zip:firefox:xpi

# Проверка бюджета производительности (JS gzip <= 250 КБ, CSS gzip <= 30 КБ, zip <= 2 МБ)
npm run perf:budget
```

### DashFlow Hub (опционально)

```bash
npm run build:hub
npm run test:hub
npm run start -w dashflow-hub
```

Подробности настройки, сопряжения и бэкапов SQLite — в [docs/HUB_OPERATIONS.md](docs/HUB_OPERATIONS.md).

---

## ⌨️ Горячие клавиши

| Сочетание | Действие |
| :--- | :--- |
| `Ctrl + K` / `Cmd + K` | Открыть палитру команд (Command Palette) |
| `/` | Сфокусировать строку поиска |
| `Alt + N` | Быстрый захват (Quick Capture) |
| `Alt + E` | Переключить режим редактирования сетки виджетов |
| `Alt + A` | Открыть каталог добавления виджетов |
| `Alt + S` | Открыть настройки дашборда |
| `Esc` | Закрыть активное модальное окно / шторку / палитру |

---

## 📚 Документация и эксплуатация

### Архитектура
- [`docs/CORE_ARCHITECTURE.md`](docs/CORE_ARCHITECTURE.md) — ядро системы, кроссбраузерная сборка и хранилище.
- [`docs/ITEMS_ARCHITECTURE.md`](docs/ITEMS_ARCHITECTURE.md) — единая модель `Item`, команды и синхронизация.
- [`docs/LAYOUT_AND_NAVIGATION_ARCHITECTURE.md`](docs/LAYOUT_AND_NAVIGATION_ARCHITECTURE.md) — пространства (Spaces), Hero Section и Floating Dock.
- [`docs/THEME_ENGINE_ARCHITECTURE.md`](docs/THEME_ENGINE_ARCHITECTURE.md) — Tactical Precision UI, локальные шрифты и WCAG AA/AAA.
- [`docs/WIDGET_CATALOG_ARCHITECTURE.md`](docs/WIDGET_CATALOG_ARCHITECTURE.md) — каталог 21 встроенного виджета и `WidgetShell`.
- [`docs/AUDIO_ARCHITECTURE.md`](docs/AUDIO_ARCHITECTURE.md) — процедурный звуковой движок на Web Audio API.
- [`docs/SECURITY_ARCHITECTURE.md`](docs/SECURITY_ARCHITECTURE.md) — модель безопасности Manifest V3 и песочница iframe.
- [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md) и [`docs/MCP_ARCHITECTURE.md`](docs/MCP_ARCHITECTURE.md) — коннекторы Hub и MCP-сервер.

### Эксплуатация, надёжность и релиз
- [`docs/DEPLOYMENT_PROCEDURES.md`](docs/DEPLOYMENT_PROCEDURES.md) — релиз в Chrome Web Store и Mozilla AMO.
- [`docs/ROLLBACK_STRATEGY.md`](docs/ROLLBACK_STRATEGY.md) — стратегия отката и аварийный сброс.
- [`docs/MONITORING.md`](docs/MONITORING.md) и [`docs/SLO.md`](docs/SLO.md) — наблюдаемость и SLO.
- [`docs/PERFORMANCE_BASELINE.md`](docs/PERFORMANCE_BASELINE.md) — замеры производительности и бюджеты.
- [`docs/BACKUP_STRATEGY.md`](docs/BACKUP_STRATEGY.md) — резервное копирование данных пользователя.

### Юридическая информация и изменения
- [`PRIVACY.md`](PRIVACY.md) / [`PRIVACY_EN.md`](PRIVACY_EN.md) — политика конфиденциальности (RU / EN).
- [`TERMS_OF_SERVICE.md`](TERMS_OF_SERVICE.md) — условия использования.
- [`docs/CHANGELOG.md`](docs/CHANGELOG.md) — полная история релизов.

---

<div align="center">
  <sub>DashFlow v4.3.0 • Лицензия GPL-3.0</sub>
</div>
