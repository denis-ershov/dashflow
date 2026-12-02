# Архитектура ядра системы (Core Architecture)

## 1. Общий обзор архитектуры

**DashFlow 2.0** построен по принципу **Core-First Architecture**. Ядро приложения полностью изолировано от предметной логики конкретных виджетов, что превращает расширение в полноценную платформу новой вкладки Chrome.

```text
┌─────────────────────────────────────────────────────────┐
│                 Chrome Manifest V3                      │
├─────────────────────────────────────────────────────────┤
│                      WXT Core                           │
│  ┌───────────────────────┐   ┌───────────────────────┐  │
│  │ Background Service    │   │ NewTab Entrypoint     │  │
│  │ Worker                │   │ (src/entrypoints/     │  │
│  │ (background.ts)       │   │  newtab/index.html)   │  │
│  └───────────┬───────────┘   └───────────┬───────────┘  │
└──────────────┼───────────────────────────┼──────────────┘
               │                           │
               ▼                           ▼
┌─────────────────────────────────────────────────────────┐
│                      CORE LAYER                         │
│  ┌───────────────┐ ┌───────────────┐ ┌───────────────┐  │
│  │ StorageAdapter│ │ Localization  │ │ Theme Engine  │  │
│  │ (keys/migrate)│ │ (i18n ru/en)  │ │ (3-layer/sRGB)│  │
│  └───────────────┘ └───────────────┘ └───────────────┘  │
│  ┌───────────────┐ ┌───────────────┐ ┌───────────────┐  │
│  │ WidgetRegistry│ │ Plugins &     │ │ Permissions   │  │
│  │ (lazy loading)│ │ SandboxBridge │ │ Consent Flow  │  │
│  └───────────────┘ └───────────────┘ └───────────────┘  │
└─────────────────────────────┬───────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────┐
│                 UI & FEATURES LAYER                     │
│  ┌───────────────────┐        ┌──────────────────────┐  │
│  │ FloatingDock+Grid │        │ 12 Built-in Widgets  │  │
│  │ (5 Breakpoints)   │        │ & Declarative Plugins│  │
│  └───────────────────┘        └──────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

---

## 2. Зоны ответственности модулей Ядра (`src/core/`)

### 2.1. Хранилище (`src/core/storage/`)
- `StorageAdapter`: единый фасад к `chrome.storage.local` с fallback на `localStorage` в dev-среде.
- Реестр строгих ключей `STORAGE_KEYS` (без magic strings).
- `dashboardMigrations.ts` читает старый плоский формат, а `dashboardSpaces.ts` переносит его в снимок v3. Содержимое Item остаётся в отдельной IndexedDB.

### 2.2. Локализация (`src/core/i18n/`)
- Поддержка русского (`ru`) и английского (`en`) языков.
- `useTranslation()` хук с типизированными ключами и параметрической интерполяцией.
- Интеграция с локалями расширения `_locales/`.

### 2.3. Движок Темы (`src/core/theme/`)
- Трёхслойная система токенов: базовые структурные токены, семантические токены темы, CSS variables.
- Чистая функциональная математика цвета в sRGB (`color.ts`), расчет относительной яркости и контраста по WCAG 2.1.
- 9 эталонных пресетов (`presets.ts`).
- Валидация кастомного CSS (`cssValidator.ts`) и санитизация обоев (`wallpaper.ts`).

### 2.4. Реестр виджетов (`src/core/widget/`)
- `WidgetRegistry`: единый реестр 12 встроенных виджетов и пользовательских плагинов.
- Ленивая загрузка (`load: () => import(...)`) для обеспечения Code Splitting и мгновенного открытия новой вкладки.

### 2.5. Плагины и Песочница (`src/core/plugins/`)
- Декларативные манифесты плагинов (`rss`, `embed`, `links`, `api`) без удаленного JS.
- Безопасный RPC-мост `SandboxBridge` для изолированного фрейма `iframe` (`sandbox="allow-scripts"` без `allow-same-origin`).

### 2.6. Менеджер Разрешений (`src/core/permissions/`)
- `PermissionManager`: управление выданными согласиями (`storage`, `network`, `bookmarks`, `geolocation`).
- Интеграция с `PermissionConsentModal`.

### 2.7. Время и календарь (`src/core/datetime/`)
- Общая логика для Hero и виджетов часов, приветствия и прогресса (ADR-016).
- `useNow(intervalMs)` — тикающее текущее время; `getClockParts`, `toTimeZone`.
- `getDayPart` + `DAY_PART_ICONS` — часть суток для приветствия (тексты — ключи `greeting.*` в i18n).
- `computePeriodProgress` / `getPeriodBounds` — прогресс года, квартала, месяца, недели (с понедельника) и дня по календарным границам, устойчиво к переходу на летнее/зимнее время.

### 2.8. Поиск (`src/core/search/`)
- Единый реестр поисковиков `SEARCH_ENGINES` (10 шт.) для поиска в Hero, виджета «Поиск» и типа `HeroSettings.defaultSearchEngine`.
- `resolveSearchTarget` — адрес открывается напрямую (только http/https), остальное — в выбранный поисковик; `openSearchTarget` открывает новую вкладку с `noopener,noreferrer`.
- `useSlashHotkey` — фокус в поле поиска по «/», если пользователь не печатает в другом поле.
- Глобальный поиск по локальному рабочему пространству выполняется в командной палитре. Поток данных и навигация описаны в [архитектуре раскладки](LAYOUT_AND_NAVIGATION_ARCHITECTURE.md#6-пространства-и-глобальный-поиск).

---

## 3. Архитектурные Решения (ADR Index)

- [ADR-004: Pure Color Math](file:///e:/DEV/Project/dashflow/docs/adr/ADR-004-pure-color-math.md)
- [ADR-005: Three-Layer Token Architecture](file:///e:/DEV/Project/dashflow/docs/adr/ADR-005-three-layer-tokens.md)
- [ADR-007: Custom CSS & Wallpaper Security](file:///e:/DEV/Project/dashflow/docs/adr/ADR-007-custom-css-security.md)
- [ADR-008: Widget Contracts & Settings Schemas](file:///e:/DEV/Project/dashflow/docs/adr/ADR-008-widget-contracts.md)
- [ADR-009: Storage Strategy & Migrations](file:///e:/DEV/Project/dashflow/docs/adr/ADR-009-storage-strategy.md)
- [ADR-010: Type-Safe i18n Strategy](file:///e:/DEV/Project/dashflow/docs/adr/ADR-010-i18n-strategy.md)
- [ADR-011: Widget Shell Resilience & Error Boundaries](file:///e:/DEV/Project/dashflow/docs/adr/ADR-011-widget-shell-resilience.md)
- [ADR-012: Widget Code Splitting & Dynamic Imports](file:///e:/DEV/Project/dashflow/docs/adr/ADR-012-widget-code-splitting.md)
- [ADR-016: Общая логика Hero и виджетов](file:///e:/DEV/Project/dashflow/docs/adr/ADR-016-shared-hero-widget-logic.md)
- [ADR-013: Responsive Grid Layout (NavRail заменён FloatingDock)](file:///e:/DEV/Project/dashflow/docs/adr/ADR-013-responsive-grid-and-nav-rail.md)
- [ADR-014: Declarative Plugins & Sandbox Bridge](file:///e:/DEV/Project/dashflow/docs/adr/ADR-014-declarative-plugins-and-sandbox-bridge.md)
- [ADR-015: Permissions Consent Flow](file:///e:/DEV/Project/dashflow/docs/adr/ADR-015-permissions-consent-flow.md)
- [ADR-019 — пространства дашборда и локальный поиск](adr/ADR-019-dashboard-spaces-and-search.md)

---

## 4. Кроссбраузерная архитектура и конвейер сборки

DashFlow поддерживает два основных целевых браузерных окружения:
1. **Google Chrome & Chromium (Manifest V3):**
   - Фоновый сервис-воркер (`background.service_worker = "background.js"`).
   - Директория сборки: `.output/chrome-mv3/`.
   - Релизный архив: `.output/dashflow-4.3.0-chrome.zip`.
2. **Mozilla Firefox & Gecko (Manifest V2 / MV3 compatible):**
   - Настройки расширения `browser_specific_settings.gecko`: `id = "dashflow@addon"`, `strict_min_version = "109.0"`.
   - Фоновые скрипты (`background.scripts = ["background.js"]`).
   - Директория сборки: `.output/firefox-mv2/`.
   - Релизный архив, `.xpi` и архив исходников для AMO: `.output/dashflow-4.3.0-firefox.zip`, `.output/dashflow-4.3.0-firefox.xpi`, `.output/dashflow-4.3.0-sources.zip`.

### Регламент директории артефактов:
Все собранные бандлы и релизные архивы сохраняются **исключительно в директории `.output/`**, не засоряя корень репозитория.

### Команды конвейера сборки:
```bash
# Chrome
npm run build:chrome      # Сборка в .output/chrome-mv3
npm run zip:chrome        # Упаковка в .output/dashflow-*-chrome.zip

# Firefox
npm run build:firefox     # Сборка в .output/firefox-mv2
npm run zip:firefox       # Упаковка в .output/dashflow-*-firefox.zip и sources.zip
npm run zip:firefox:xpi   # Упаковка в .output/dashflow-*-firefox.xpi

# Кроссбраузерная мультисборка
npm run build:all         # Сборка Chrome и Firefox
npm run zip:all           # Упаковка Chrome и Firefox
```

