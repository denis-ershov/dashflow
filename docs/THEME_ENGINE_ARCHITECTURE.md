# Архитектура Дизайн-Системы и Theme Engine (Theme Engine Architecture)

## 1. Обзор и Принципы

**Theme Engine** — это ядро визуальной системы DashFlow, построенное на строгой трёхслойной архитектуре токенов, чистой функциональной цветовой математике без доступа к DOM и детерминированной безопасности.

### Ключевые принципы
1. **Чистые функции (Separation of Concerns):** Вся математика цветов (`color.ts`), вывод токенов (`tokens.ts`), валидация CSS (`cssValidator.ts`), санитизация обоев (`wallpaper.ts`) и миграции (`migrations.ts`) являются чистыми функциями без сайд-эффектов и без обращений к DOM (`document`, `window`). Они полностью изолированы и покрыты быстрыми unit-тестами.
2. **Единая точка монтирования в DOM:** Единственный модуль, имеющий право взаимодействовать с `document.head` и `document.documentElement` — это `applyTheme.ts`.
3. **Безопасность по умолчанию:** Пользовательский CSS валидируется на отсутствие сетевых утечек (`@import`, сторонние `url()`), скримов и небезопасных протоколов.
4. **Доступность (WCAG 2.1 AA/AAA):** Контраст каждого пресета подтверждён математически. Минимальный интерактивный размер элементов — 44×44 px (Правило 16).
5. **Mobile First и Адаптивность:** Полная поддержка от мобильных устройств (360 px) до 4K мониторов (3840 px) без горизонтального скролла и таблиц на узких экранах.

---

## 2. Структура Компонентов и Слоев

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                            Zustand Theme Store                              │
│         (useThemeStore: активный пресет, кастомные токены, обои, CSS)       │
│         Персистентность: persist middleware (StorageAdapter, STORAGE_KEYS) │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                    ┌──────────────────┴──────────────────┐
                    ▼                                     ▼
      ┌───────────────────────────┐         ┌───────────────────────────┐
      │     migrations.ts         │         │     cssValidator.ts       │
      │  (миграция v1 -> v2)      │         │  (проверка @import, url)  │
      └───────────────────────────┘         └───────────────────────────┘
                    │                                     │
                    ▼                                     ▼
      ┌───────────────────────────┐         ┌───────────────────────────┐
      │     presets.ts            │         │     wallpaper.ts          │
      │  (9 эталонных палитр)     │         │  (санитизация URL, scrim) │
      └─────────────┬─────────────┘         └─────────────┬─────────────┘
                    │                                     │
                    ▼                                     ▼
      ┌───────────────────────────┐         ┌───────────────────────────┐
      │     tokens.ts & color.ts  │         │     applyTheme.ts         │
      │  (resolveTheme, math sRGB)│ ──────> │  (инъекция <style> в DOM) │
      └───────────────────────────┘         └─────────────┬─────────────┘
                                                          │
                                                          ▼
                                            ┌───────────────────────────┐
                                            │      DOM / CSS Tokens     │
                                            │  (--dashflow-*, data-theme│
                                            └───────────────────────────┘
```

---

## 3. Трёхслойная Система Токенов

Токены организованы в `src/styles/tokens.css` и транслируются в Tailwind 4 (`@theme`):

1. **Слой 1 — Структурные токены (не зависят от темы):**
   - Шкала `z-index`: `--z-base: 0`, `--z-card: 10`, `--z-raised: 20`, `--z-dropdown: 30`, `--z-sticky: 40`, `--z-overlay: 50`, `--z-modal: 60`, `--z-popover: 70`, `--z-toast: 80`.
   - Шкала скруглений: выбирается в `useThemeStore` (`sharp` по умолчанию — `2/4/6/8/10 px`, `soft`, `round`).
   - Локальные шрифты (`src/styles/fonts.css`, `src/core/theme/fonts.ts`): `Sofia Sans` (по умолчанию), `Inter`, `Jura`, `IBM Plex Mono` (`tabular-nums`), `System UI` — без внешних CDN.
   - Тайминги анимаций (`--duration-fast: 150ms`, `--duration-normal: 200ms`, `--duration-slow: 250ms`, кривая `--ease-expo: cubic-bezier(0.16, 1, 0.3, 1)`). Все анимации отключены при `prefers-reduced-motion: reduce`.
   - Шкала отступов: целочисленные шаги Tailwind (0.5=2px, 1=4px, 2=8px, 3=12px, 4=16px, 6=24px, 8=32px, 12=48px, 16=64px).

2. **Слой 2 — Семантические токены темы (`--dashflow-*`):**
   - 24 ключевых цвета: `canvas`, `surface`, `surfaceHover`, `surfaceActive`, `fg`, `fgMuted`, `fgDim`, `line`, `lineHover`, `primary`, `primaryHover`, `primaryActive`, `primaryFg`, `secondary`, `secondaryHover`, `secondaryFg`, `accent`, `accentFg`, `danger`, `dangerFg`, `warning`, `warningFg`, `success`, `successFg`, а также `glassBg` и `glassLine`.
   - Скаляры: `--dashflow-radius`, `--dashflow-font-sans`, `--dashflow-font-mono`.

3. **Слой 3 — Псевдонимы совместимости:**
   - `--color-bg`, `--color-surface`, `--color-primary`, `--color-text`, `--glass-bg`, `--shadow-1`, `--shadow-2`, `--shadow-3` для плавного взаимодействия и обратной совместимости.

### Динамическое управление и чистота стилей
- Ранее существовавший статический оверрайд `[data-theme='light']` в `tokens.css` удален. Все цвета темы и переопределения динамически генерируются и внедряются через `applyTheme.ts` в `<style id="dashflow-theme-tokens">`.
- Атрибут `data-theme` на элементе `<html>` отражает тип текущей темы (`dark` / `light`) и управляется централизованно.

### Персистентность и синхронизация (Zustand Persist)
- `useThemeStore` использует Zustand `persist` middleware, сериализуя тему в `StorageAdapter` по ключу `STORAGE_KEYS.THEME` (`dashflow_theme_store`).
- Коллбек `onRehydrateStorage` вызывает `syncToDom()`, гарантируя мгновенное применение темы и обоев до рендера компонентов без мерцания (FOUC).
- Метод `initialize()` производит мягкую инициализацию: если тема уже гидрирована из хранилища, она не сбрасывается к значениям по умолчанию.
- Поддерживается двусторонняя синхронизация между `useAppStore` и `useThemeStore`: изменение темы в настройках мгновенно применяет соответствующий пресет темы (`neutral-dark`, `default-light` и др.).

---

## 4. Цветовая Математика и Контраст WCAG 2.1 (`color.ts`)

- Все вычисления проводятся в sRGB с нормализацией компонент `[0, 1]` с плавающей точкой (`Rgba`).
- **Относительная яркость ($L$):**
  $$L = 0.2126 \cdot R_{lin} + 0.7152 \cdot G_{lin} + 0.0722 \cdot B_{lin}$$
  где гамма-коррекция: $C_{lin} = C / 12.92$ при $C \le 0.04045$, иначе $((C + 0.055) / 1.055)^{2.4}$.
- **Контраст по WCAG 2.1:**
  $$\text{Ratio} = \frac{L_1 + 0.05}{L_2 + 0.05}$$
- **Плющение альфа-канала (`flatten`):**
  $$C_{flat} = \alpha \cdot C_{fg} + (1 - \alpha) \cdot C_{bg}$$
  Позволяет достоверно измерять контраст полупрозрачных поверхностей (`glassBg`, `surfaceHover`) на фоне `canvas`.

---

## 5. Эталонные Пресеты Тем (`presets.ts`)

Система включает 9 готовых пресетов с гарантированным контрастом:

| Пресет | Идентификатор | Описание | WCAG Grade |
|---|---|---|---|
| **Neutral Dark** | `neutral-dark` | Сбалансированная тёмная тема по умолчанию | AAA |
| **Deep Blue** | `deep-blue` | Классическая синяя гамма DashFlow (ex default-dark) | AA |
| **Default Light** | `default-light` | Чистая светлая тема с мягким контрастом | AA |
| **Midnight Purple**| `midnight` | Глубокая фиолетовая палитра | AA |
| **Ocean Teal** | `ocean` | Морская бирюзовая палитра | AA |
| **Minimal Mono** | `minimal` | Строгий монохром | AAA |
| **Aurora Emerald** | `aurora` | Изумрудное северное сияние | AA |
| **Glass** | `glass` | Матовое стекло с размытием фона | AA |
| **High Contrast** | `high-contrast`| Максимальный контраст (чёрно-белая с желтым акцентом) | AAA |

---

## 6. Безопасность и Валидация

### Валидатор Custom CSS (`cssValidator.ts`)
- Ограничение размера: не более 50 000 символов (`MAX_CSS_LENGTH`).
- Блокировка директивы `@import` (защита от сетевых утечек IP пользователя).
- Блокировка внешних протоколов в `url()` и `@font-face`: разрешены только `data:`, `chrome-extension:` и опционально `https:` при включенном тумблере `allowExternalCss`.
- Блокировка устаревших XSS-векторов (`behavior:`, `-moz-binding:`).

### Валидатор Обоев (`wallpaper.ts`)
- Разрешены только безопасные протоколы: `https:`, `data:`, `chrome-extension:`.
- Запрещены `http:`, `javascript:`, `file:`, непарные кавычки и управляющие символы.
- Автоматический расчет затемнения `--app-scrim` (от 0.0 до 0.9, по умолчанию 0.3) для сохранения читаемости текста поверх фото-обоев.

---

## 7. Компоненты UI

Дизайн-система построена на атомарном компонентном подходе в `src/ui/`:

1. **`src/ui/primitives/`:**
   - `Button`: варианты `primary`, `secondary`, `ghost`, `danger`, `glass`; размеры `sm`, `md`, `lg`; зона нажатия $\ge 44 \times 44$ px.
   - `Input`: доступное поле ввода с иконкой, `aria-invalid`, `aria-describedby` для ошибок.
   - `Switch`: нативный `<button role="switch" aria-checked>` с поддержкой клавиатуры (Space, Enter).
   - `Slider`: доступный ползунок диапазона с лейблом и выводом единиц.
   - `Tooltip`: всплывающая подсказка с поддержкой наведения и клавиатурного фокуса.
   - `Badge`: метки статусов на семантических цветах темы.
2. **`src/ui/overlays/`:**
   - `Modal`: диалоговое окно с `role="dialog"`, `aria-modal="true"`, анимацией масштабирования.
   - `Drawer`: выкатная боковая панель с плавной анимацией.
   - `Dropdown`: контекстное меню с клавиатурной навигацией.
   - `useFocusTrap`: хук удержания фокуса внутри модалок (Tab / Shift+Tab), закрытия по `Escape` и возврата фокуса на вызвавший элемент при закрытии.
3. **`src/ui/feedback/`:**
   - `Spinner`: индикатор загрузки с `role="status"` и доступным текстом для screen reader.
   - `Skeleton`: анимированный плейсхолдер с `aria-hidden="true"`.
   - `EmptyState`: заглушка пустого состояния с иконкой и действием.
   - `ErrorState`: блок ошибки с `role="alert"` и кнопкой повтора.
4. **`src/features/appearance/`:**
   - `PresetGrid`: сетка выбора готовых тем с бейджами контраста.
   - `WallpaperPicker`: выбор фото-обоев и управление затемнением scrim.
   - `CustomCssEditor`: редактор пользовательского CSS с проверкой безопасности и счетчиком символов.
   - `AppearanceModal`: единое окно настройки тем с вкладками.

---

## Правила использования токенов в разметке

- **Размер шрифта** — только шкала: `text-2xs` (11px) … `text-display-lg`. Произвольные `text-[Npx]` запрещены.
- **Радиусы** — `rounded-xs…xl` и `rounded-full`; значения задаёт пресет темы (sharp/soft/round). `rounded-2xl/3xl/4xl` отключены (`initial`).
- **Цвета интерфейса** — только семантические токены (`surface*`, `fg*`, `line*`, `primary*`, `secondary`, `accent`, `success`, `warning`, `danger`, `info`). `white`/`black` допустимы как контрастные чернила на насыщенной заливке.
- **Иллюстративные цвета данных** (погода, качество воздуха, заглушки закладок, полосы прогресса) могут использовать палитру Tailwind; разрешённые файлы перечислены в `tests/unit/styles/designSystem.guard.test.ts`.
- **Производные переменные** (`--dashflow-glass-bg-hover`, `--dashflow-glass-bg-subtle`, `--dashflow-glass-border-hover`, `--dashflow-tint-subtle*`) вычисляются в `tokens.css` через `color-mix` из переменных темы и сами подстраиваются под любой пресет.
- **Шрифты** — интерфейс на системном стеке; `font-display` — Outfit, встроенный в сборку (`@fontsource-variable/outfit`), без кириллицы; `font-serif`, `font-mono` — системные стеки. Внешние CDN шрифтов запрещены, CSP их не пропускает.

Нарушения ловит тест-страж `designSystem.guard.test.ts`: размеры вне шкалы, радиусы вне шкалы, `var(--…)` без объявления, цвета палитры и несуществующие токены в элементах интерфейса, внешние шрифты.

---

## Обои и текст поверх них

- `applyWallpaper(url, scrim)` — единственная точка: проверяет URL (`sanitizeWallpaperUrl`), ограничивает scrim диапазоном 0..1, выставляет `--app-bg-image`, `--app-scrim` и атрибут `data-wallpaper` на `<html>`.
- `WallpaperBackground` только читает эти переменные: изображение, чёрный слой с `opacity: var(--app-scrim)` и виньетку `.wallpaper-hero-vignette` за Hero-зоной.
- `.on-wallpaper` (globals.css) при `data-wallpaper` переопределяет `--dashflow-fg`, `--dashflow-fg-muted`, `--dashflow-fg-dim` на светлые чернила `--dashflow-on-wallpaper*` и добавляет тень `--dashflow-on-wallpaper-shadow`. Применяется к элементам без своей подложки (приветствие, часы, дата). Переопределяются переменные, а не `color`: дочерние `text-fg*` подхватывают их сами, акцентные цвета не меняются.

---

## Настройка «Анимации интерфейса»

`useAppStore.setAnimationsEnabled(false)` вызывает `applyMotionPreference` (`src/core/theme/applyTheme.ts`), который ставит `data-motion="reduced"` на `<html>`. В `tokens.css` этот атрибут включает тот же режим, что и системный `prefers-reduced-motion`: длительности 1ms для всех переходов и анимаций. Значение хранится в ключе `app_animations` и применяется при `initialize()`.
