# Архитектура каталога и встроенных виджетов DashFlow

## 1. Структура компонентов и каталог виджетов

Встроенные виджеты используют манифесты с динамическим импортом (`load: () => import(...)`).

| Идентификатор | Название (i18n) | Категория | Поверхность | Разрешения | Описание и ключевые возможности |
|---|---|---|---|---|---|
| `clock` | `widgets.clock` | `utilities` | `chromeless` | — | Цифровые часы и дата с мировыми часовыми поясами (UTC, Лондон, Москва, Дубай, Токио и др.), неоновым свечением (Glow), пульсирующим двоеточием, форматами даты и Flip-карточками |
| `search` | `widgets.search` | `utilities` | `chromeless` | — | Поисковая строка Spotlight с традиционными и AI-поисковиками (Perplexity AI, ChatGPT, Claude AI, Brave Search, Google, Yandex), шорткатом `[/]` и кастомным placeholder |
| `greeting` | `widgets.greeting` | `hero` | `chromeless` | — | Персонализированное умное приветствие, пользовательский статус/девиз, неоновый ореол и адаптивная типографика |
| `yearProgress` | `widgets.yearProgress` | `hero` | `chromeless` | — | Индикатор прогресса времени с переключением год / квартал (Q1-Q4) / месяц / неделя / день, расчетом оставшихся дней/часов и 4 неоновыми градиентами |
| `weather` | `widgets.weather` | `utilities` | `panel` | `network`, `storage`, `geolocation` | Умная метеостанция 3.0 с авто-геолокацией, 4 макетами (dashboard, compact, hourly, weekly), 24ч таймлайном, 7-дневными термо-барами, сеткой атмосферных метрик и секционированными подсказками |
| `todo` | `widgets.todo` | `productivity` | `panel` | `storage` | Единый модуль задач с 4 видами (Список / Канбан / По срокам / Компакт), трекером привычек и интеграциями Linear, Jira, Notion, Trello, Asana, YouGile (`direct` / `hub`) |
| `inbox` | `widgets.inbox` | `productivity` | `panel` | `storage` | Лента Item со статусом `inbox`, быстрый ввод, группировка по дате, обработка выделенных записей |
| `kanban` | `widgets.kanban` | `productivity` | `panel` | `storage` | Представление Item по колонкам доски, перенос мышью, касанием и клавиатурой, детали карточки и предупреждения WIP |
| `digest` | `digest.name` | `news` | `panel` | `storage` | Утренний выпуск из локального кеша, расписание и архив |
| `agenda` | `widgets.agenda` | `productivity` | `panel` | `storage`, необязательный хост календаря | Расписание дня (почасовой таймлайн с маркером «сейчас») и недели (7-дневная сетка), быстрое добавление, пресеты Google Calendar и Apple iCloud (`webcal://`) |
| `reminders` | `widgets.reminders` | `productivity` | `panel` | `storage`, `network` | Напоминания с вкладками (Предстоящие / Просроченные / Готовые), пресетами времени, отсрочкой и синхронизацией событий Google / Apple Calendar |
| `notifications` | `widgets.notifications` | `productivity` | `panel` | `storage` | Центр уведомлений с фильтрами, отметкой прочтения и контрактом транспорта (`none` / `websocket` / `webhook` / `sse` / `hub`) под OpenStream Nexus |
| `notes` | `widgets.notes` | `productivity` | `panel` | `storage` | Заметки Pro с гарнитурами шрифта (Sans, Code Mono для сниппетов, Serif), автопереносом строк, переключением Правка / Предпросмотр, счетчиком слов и знаков |
| `pomodoro` | `widgets.pomodoro` | `productivity` | `panel` | `storage` | Pomodoro таймер глубокого фокуса: цикл из 4 сессий с точечным прогрессом, длинный перерыв, автостарт и гармонический колокол Web Audio API |
| `quickLinks` | `widgets.quickLinks` | `productivity` | `tiles` | `storage` | Быстрые ссылки с геометрическими силуэтами (сквиркл, круг, квадрат), адаптивной плотностью колонок (2–6) и отображением домена |
| `bookmarks` | `widgets.bookmarks` | `productivity` | `tiles` | `bookmarks` | Закладки браузера и пользовательские папки: модальное окно добавления/редактирования с кастомными иконками (авто/файл/эмодзи/буква), фоном, Drag & Drop и кликом колёсиком |
| `quotes` | `widgets.quotes` | `entertainment` | `panel` | — | Вдохновляющие цитаты с выбором типографики (Serif, Sans, Mono), настраиваемым автообновлением (1ч, 4ч, 24ч) и анимацией копирования |
| `systemMonitor` | `widgets.systemMonitor` | `developer` | `panel` | — | Монитор системы с двумя макетами (карточки и детальные горизонтальные шкалы Bars), индикаторами батареи, памяти, сети и настраиваемой частотой опроса |
| `iframe` | `widgets.iframe` | `utilities` | `panel` | `network` | Встраивание безопасных веб-страниц с тулбаром заголовка, кнопками перезагрузки, перехода во вкладку и управлением скроллом |
| `rssReader` | `widgets.rssReader` | `news` | `panel` | `network`, `storage` | RSS ридер с режимами чтения, 7 режимами сортировки (по времени, популярности, тренду, смешиванию источников и др.), метриками вовлечённости и OPML |
| `nexusChat` | `widgets.nexusChat` | `productivity` | `panel` | `network`, `storage` | Быстрый ИИ-чат с настраиваемым endpoint OpenStream Nexus и fallback на подключённый Hub |

---

## 2. Изоляция сбоев и WidgetShell 2.0

Каждый виджет на дашборде оборачивается в компонент `WidgetShell` (`src/core/widget/WidgetShell.tsx`), который:
1. Предоставляет изолированный `WidgetErrorBoundary`, перехватывающий любые исключения во время рендеринга виджета без падения всего дашборда.
2. Безопасно логирует стек вызовов ошибки без раскрытия пользовательских настроек.
3. Обеспечивает отображение одной из трех поверхностей: `chromeless`, `panel` (нео-стекло `.glass-card`), `tiles`.
4. Инкапсулирует элементы управления режима редактирования (ручка перетаскивания `GripVertical`, кнопка настроек, кнопка удаления).

---

## 3. Безопасность и песочница

1. **Iframe Security:** Запрещен флаг `allow-same-origin` в песочнице `sandbox="allow-scripts allow-forms allow-popups"` (ADR-007). Запрещены потенциально опасные схемы URL (`javascript:`, `data:`, `file:`, `chrome:`).
2. **RSS Pipeline Security:** Все ссылки новостей валидируются на протоколы `https:` и `http:`. Тег `img` для превью картинок использует `referrerPolicy="no-referrer"`.
3. **Хранилище:** Ключи виджетов централизованы в `STORAGE_KEYS` (`TODO_ITEMS`, `NOTES_CONTENT`, `QUICK_LINKS`, `WEATHER_CACHE`).
