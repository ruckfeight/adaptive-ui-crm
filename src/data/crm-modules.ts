export interface CrmModule {
  id: string;
  title: string;
  category: 'Огляд' | 'Продажі та клієнти' | 'Операції' | 'Фінанси та система';
  description: string;
}

export const CRM_MODULES: CrmModule[] = [
  // Огляд
  { id: 'dashboard', title: 'Панель даних', category: 'Огляд', description: 'Зведена аналітика, KPI та ключові показники дня.' },
  { id: 'analytics', title: 'Аналітика продажів', category: 'Огляд', description: 'Графіки конверсії, динаміка виручки та воронка.' },
  { id: 'reports', title: 'Звіти та експорт', category: 'Огляд', description: 'Формування регулярних звітів у PDF та Excel.' },
  { id: 'activity', title: 'Журнал активності', category: 'Огляд', description: 'Хронологія останніх дій команди в системі.' },

  // Продажі та клієнти
  { id: 'leads', title: 'Ліди', category: 'Продажі та клієнти', description: 'Вхідні заявки та первинна кваліфікація клієнтів.' },
  { id: 'deals', title: 'Угоди', category: 'Продажі та клієнти', description: 'Канбан-дошка активних продажів за етапами.' },
  { id: 'clients', title: 'Клієнти', category: 'Продажі та клієнти', description: 'База контактів, історія звернень і нотатки.' },
  { id: 'companies', title: 'Компанії', category: 'Продажі та клієнти', description: 'Картки B2B-організацій та реквізити партнерів.' },

  // Операції
  { id: 'tasks', title: 'Задачі', category: 'Операції', description: 'Список поточних доручень, дедлайни та статуси.' },
  { id: 'projects', title: 'Проєкти', category: 'Операції', description: 'Управління клієнтськими проєктами та етапами.' },
  { id: 'calendar', title: 'Календар', category: 'Операції', description: 'Планування дзвінків, зустрічей і нагадувань.' },
  { id: 'documents', title: 'Документи', category: 'Операції', description: 'Договори, акти та комерційні пропозиції.' },

  // Фінанси та система
  { id: 'invoices', title: 'Рахунки', category: 'Фінанси та система', description: 'Виставлення інвойсів та контроль оплат.' },
  { id: 'payments', title: 'Платежі', category: 'Фінанси та система', description: 'Облік надходжень, витрат і касового розриву.' },
  { id: 'team', title: 'Команда', category: 'Фінанси та система', description: 'Співробітники, ролі та права доступу.' },
  { id: 'settings', title: 'Налаштування', category: 'Фінанси та система', description: 'Конфігурація системи, інтеграції та шаблони.' },
];

export const CRM_CATEGORIES = [
  'Огляд',
  'Продажі та клієнти',
  'Операції',
  'Фінанси та система',
] as const;

export interface ExperimentTask {
  id: string;
  title: string;
  description: string;
  steps: string[]; // Послідовність id модулів, які треба відкрити
}

export const EXPERIMENT_TASKS: ExperimentTask[] = [
  {
    id: 'lead-to-invoice',
    title: 'Сценарій 1: Навігація у процесі ведення нового клієнта',
    description: 'Послідовний перехід менеджера з продажу від заявки до виставлення рахунку.',
    steps: ['leads', 'clients', 'deals', 'documents', 'invoices'],
  },
  {
    id: 'daily-ops',
    title: 'Сценарій 2: Навігація під час контролю проєктів',
    description: 'Послідовна перевірка панелі даних, задач, проєктів, календаря та команди.',
    steps: ['dashboard', 'tasks', 'projects', 'calendar', 'team'],
  },
  {
    id: 'finance-audit',
    title: 'Сценарій 3: Навігація під час фінансової звірки',
    description: 'Послідовний перехід між платежами, рахунками, аналітикою та звітами.',
    steps: ['payments', 'invoices', 'analytics', 'reports'],
  },
];

export interface DemoProfile {
  id: string;
  label: string;
  roleDescription: string;
  sequence: string[]; // Типова послідовність переходів для симуляції
}

export const DEMO_PROFILES: DemoProfile[] = [
  {
    id: 'sales-manager',
    label: 'Менеджер продажів',
    roleDescription: 'Активна робота з лідами, клієнтами, угодами та документами',
    sequence: [
      'leads', 'clients', 'deals', 'documents', 'leads',
      'clients', 'deals', 'invoices', 'leads', 'clients', 'deals',
    ],
  },
  {
    id: 'financier',
    label: 'Фінансист',
    roleDescription: 'Контроль платежів, рахунків, аналітики та експорту звітів',
    sequence: [
      'payments', 'invoices', 'reports', 'analytics', 'payments',
      'invoices', 'companies', 'payments', 'invoices', 'reports',
    ],
  },
  {
    id: 'project-lead',
    label: 'Керівник проєктів',
    roleDescription: 'Координація задач, проєктів, календаря та команди',
    sequence: [
      'dashboard', 'projects', 'tasks', 'calendar', 'team',
      'projects', 'tasks', 'activity', 'projects', 'tasks', 'calendar',
    ],
  },
];