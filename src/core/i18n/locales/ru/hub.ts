export const hub = {
  title: 'DashFlow Hub',
  description:
    'Подключите локальный или удалённый (HTTPS) Hub для синхронизации Items и Boards с этим устройством.',
  privacy:
    'При подключении все Items и Boards будут синхронизироваться с Hub. Локальные данные сохранятся после отключения.',
  endpoint: 'Адрес Hub',
  code: 'Одноразовый код',
  pair: 'Подключить Hub',
  pairCommand: 'dashflow-hub pair --origin',
  allowlistHint:
    '1. Добавьте origin этого расширения в настройки Hub (extensionOrigins в config.json или переменная DASHFLOW_HUB_EXTENSION_ORIGINS):',
  pairInstructions:
    '2. В терминале Hub выполните команду, чтобы получить 6-значный одноразовый код:',
  extensionOrigin: 'Origin расширения',
  pairingHelp:
    'Введите 6 цифр из вывода команды pair (не API-токен). Код действует 5 минут и используется один раз.',
  codeDigitsOnly: 'Нужен 6-значный цифровой код из команды pair, а не текстовый токен.',
  copyCommand: 'Копировать команду',
  copied: 'Скопировано',
  disconnect: 'Отключить Hub',
  retry: 'Повторить синхронизацию',
  connected: 'Подключено',
  connecting: 'Подключение',
  offline: 'Нет связи',
  error: 'Ошибка синхронизации',
  disconnected: 'Не подключено',
  lastSync: 'Последняя синхронизация',
  retryAt: 'Следующая попытка',
  issue: {
    address:
      'Проверьте адрес Hub. Используйте https:// для удалённого сервера или http://127.0.0.1:47831 для локального.',
    permissions: 'Браузер не выдал доступ к этому адресу.',
    pairing: 'Не удалось использовать код. Проверьте его и попробуйте создать новый.',
    unauthorized: 'Сопряжение истекло или не прошло проверку. Создайте новый код.',
    network: 'Hub недоступен. Проверьте соединение и повторите попытку.',
    data: 'Hub вернул некорректные данные. Повторите попытку позже.',
    size: 'Передаваемые данные превышают допустимый размер.',
  },
  requestFailed: 'Не удалось выполнить запрос к Hub.',
  pairingPermissionFailed: 'Не удалось запросить доступ к адресу Hub.',
  historyTitle: 'Предыдущая версия',
  earlierVersion: 'Есть более ранняя версия',
  historyUnavailable: 'Не удалось загрузить предыдущую версию.',
  historyEmpty: 'Предыдущих версий нет.',
} as const;
