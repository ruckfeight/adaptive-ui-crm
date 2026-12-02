'use client';

import { useState } from 'react';
import { CrmModule } from '../core/types';

interface ModuleWorkspaceProps {
  module: CrmModule;
  totalClicks: number;
  passiveStats: {
    hovers: number;
    focuses: number;
    lastSignal: string;
  };
}

interface MockRow {
  id: string;
  name: string;
  owner: string;
  status: string;
  statusColor: string;
  value: string;
}

interface ModuleContent {
  actionLabel: string;
  kpis: Array<{ label: string; value: string; delta: string }>;
  rows: MockRow[];
}

const MODULE_CONTENT: Record<string, ModuleContent> = {
  dashboard: {
    actionLabel: 'Оновити показники',
    kpis: [
      { label: 'Виручка за місяць', value: '645 200 ₴', delta: '+14% до плану' },
      { label: 'Активні угоди', value: '48', delta: '12 на фінальному етапі' },
      { label: 'Виконання SLA', value: '94.2%', delta: 'У межах норми' },
    ],
    rows: [
      { id: 'KPI-01', name: 'План продажів Q4', owner: 'Відділ продажів', status: 'Випереджає', statusColor: 'bg-emerald-100 text-emerald-800', value: '108%' },
      { id: 'KPI-02', name: 'Середній час відповіді ліду', owner: 'Підтримка', status: 'В нормі', statusColor: 'bg-blue-100 text-blue-800', value: '14 хв' },
      { id: 'KPI-03', name: 'Прострочені задачі команди', owner: 'Операції', status: 'Увага', statusColor: 'bg-amber-100 text-amber-800', value: '3 шт.' },
    ],
  },
  analytics: {
    actionLabel: 'Побудувати зріз',
    kpis: [
      { label: 'Конверсія лід → угода', value: '24.6%', delta: '+3.1% за місяць' },
      { label: 'Середній цикл угоди', value: '11 днів', delta: '-2 дні до Q3' },
      { label: 'LTV клієнта', value: '184 000 ₴', delta: '+9% рік до року' },
    ],
    rows: [
      { id: 'AN-11', name: 'Канал: Органічний пошук', owner: 'Маркетинг', status: 'Топ ROI', statusColor: 'bg-emerald-100 text-emerald-800', value: '31.4% конв.' },
      { id: 'AN-12', name: 'Канал: Партнерські рекомендації', owner: 'Продажі', status: 'Стабільно', statusColor: 'bg-blue-100 text-blue-800', value: '27.8% конв.' },
      { id: 'AN-13', name: 'Канал: Таргетована реклама', owner: 'Маркетинг', status: 'Оптимізація', statusColor: 'bg-amber-100 text-amber-800', value: '14.2% конв.' },
    ],
  },
  reports: {
    actionLabel: 'Сформувати звіт',
    kpis: [
      { label: 'Згенеровано за місяць', value: '34', delta: 'PDF та Excel' },
      { label: 'Заплановані розсилки', value: '6', delta: 'Щоп’ятниці о 17:00' },
      { label: 'Останній експорт', value: 'Сьогодні', delta: '10:42' },
    ],
    rows: [
      { id: 'REP-201', name: 'Зведений звіт продажів за листопад', owner: 'Олександра К.', status: 'Готово', statusColor: 'bg-emerald-100 text-emerald-800', value: 'PDF • 2.4 МБ' },
      { id: 'REP-202', name: 'Реєстр дебіторської заборгованості', owner: 'Бухгалтерія', status: 'Оновлено', statusColor: 'bg-blue-100 text-blue-800', value: 'XLSX • 840 КБ' },
      { id: 'REP-203', name: 'Завантаження менеджерів за тиждень', owner: 'Ірина М.', status: 'Формується', statusColor: 'bg-amber-100 text-amber-800', value: 'CSV • 120 КБ' },
    ],
  },
  activity: {
    actionLabel: 'Експортувати лог',
    kpis: [
      { label: 'Подій за сьогодні', value: '218', delta: '12 активних користувачів' },
      { label: 'Змін статусів угод', value: '29', delta: 'Без конфліктів' },
      { label: 'Системні сповіщення', value: '0', delta: 'Помилок немає' },
    ],
    rows: [
      { id: 'LOG-904', name: 'Переведено угоду #408 на етап «Договір»', owner: 'Олександра К.', status: 'Угоди', statusColor: 'bg-blue-100 text-blue-800', value: '2 хв тому' },
      { id: 'LOG-903', name: 'Зафіксовано оплату за рахунком №881', owner: 'Бухгалтерія', status: 'Фінанси', statusColor: 'bg-emerald-100 text-emerald-800', value: '18 хв тому' },
      { id: 'LOG-902', name: 'Додано новий коментар до задачі TSK-215', owner: 'Ірина М.', status: 'Задачі', statusColor: 'bg-slate-100 text-slate-700', value: '41 хв тому' },
    ],
  },
  leads: {
    actionLabel: '+ Новий лід',
    kpis: [
      { label: 'Нові ліди сьогодні', value: '19', delta: '6 очікують дзвінка' },
      { label: 'Кваліфіковано', value: '68%', delta: '+5% до тижня' },
      { label: 'Гарячі заявки', value: '7', delta: 'Пріоритет до 16:00' },
    ],
    rows: [
      { id: 'LD-501', name: 'Запит на демо CRM — ТОВ «Гроно»', owner: 'Олександра К.', status: 'Гарячий', statusColor: 'bg-rose-100 text-rose-800', value: 'Сайт' },
      { id: 'LD-502', name: 'Консультація по тарифу Pro — ЛогіТранс', owner: 'Ірина М.', status: 'В роботі', statusColor: 'bg-blue-100 text-blue-800', value: 'Telegram' },
      { id: 'LD-503', name: 'Міграція бази 5000+ контактів', owner: 'Андрій П.', status: 'Кваліфікація', statusColor: 'bg-amber-100 text-amber-800', value: 'Дзвінок' },
    ],
  },
  deals: {
    actionLabel: '+ Нова угода',
    kpis: [
      { label: 'Сума у воронці', value: '1 120 000 ₴', delta: '14 активних угод' },
      { label: 'Очікуване закриття', value: '310 000 ₴', delta: 'Цього тижня' },
      { label: 'Середній чек', value: '80 000 ₴', delta: '+8% до плану' },
    ],
    rows: [
      { id: 'DL-408', name: 'ТОВ «ВестЛогістик» — Впровадження Business', owner: 'Олександра К.', status: 'Переговори', statusColor: 'bg-blue-100 text-blue-800', value: '85 000 ₴' },
      { id: 'DL-409', name: 'АгроТех Сервіс — Річна ліцензія', owner: 'Ірина М.', status: 'КП надіслано', statusColor: 'bg-amber-100 text-amber-800', value: '120 000 ₴' },
      { id: 'DL-410', name: 'Студія «Норд» — Підключення команди', owner: 'Андрій П.', status: 'Успішно', statusColor: 'bg-emerald-100 text-emerald-800', value: '32 000 ₴' },
    ],
  },
  clients: {
    actionLabel: '+ Додати контакт',
    kpis: [
      { label: 'Всього контактів', value: '1 428', delta: '+42 за місяць' },
      { label: 'Активні клієнти', value: '312', delta: 'Повторні звернення 61%' },
      { label: 'NPS лояльність', value: '74', delta: 'Високий рівень' },
    ],
    rows: [
      { id: 'CL-104', name: 'Мельник Олександр — Операційний директор', owner: 'Ірина М.', status: 'VIP', statusColor: 'bg-emerald-100 text-emerald-800', value: '4 угоди' },
      { id: 'CL-105', name: 'Коваленко Марина — Керівник закупівель', owner: 'Олександра К.', status: 'Активний', statusColor: 'bg-blue-100 text-blue-800', value: '2 угоди' },
      { id: 'CL-106', name: 'Савченко Дмитро — Фінансовий аналітик', owner: 'Андрій П.', status: 'Потребує зв’язку', statusColor: 'bg-amber-100 text-amber-800', value: '1 угода' },
    ],
  },
  companies: {
    actionLabel: '+ Нова компанія',
    kpis: [
      { label: 'B2B-організацій', value: '286', delta: '+11 цього місяця' },
      { label: 'Ключові партнери', value: '38', delta: '64% загальної виручки' },
      { label: 'Заповненість реквізитів', value: '91%', delta: 'ЄДРПОУ перевірено' },
    ],
    rows: [
      { id: 'CMP-71', name: 'ТОВ «АгроТех Сервіс»', owner: 'Ірина М.', status: 'Партнер', statusColor: 'bg-emerald-100 text-emerald-800', value: '240 000 ₴/рік' },
      { id: 'CMP-72', name: 'ТОВ «ВестЛогістик»', owner: 'Олександра К.', status: 'У процесі', statusColor: 'bg-blue-100 text-blue-800', value: '85 000 ₴' },
      { id: 'CMP-73', name: 'ПП «МедіаПростір»', owner: 'Андрій П.', status: 'Архів', statusColor: 'bg-slate-100 text-slate-700', value: '48 000 ₴' },
    ],
  },
  tasks: {
    actionLabel: '+ Створити задачу',
    kpis: [
      { label: 'На сьогодні', value: '11', delta: '3 високий пріоритет' },
      { label: 'Завершено за тиждень', value: '47', delta: '+15% продуктивності' },
      { label: 'Прострочені', value: '1', delta: 'Перенесено на завтра' },
    ],
    rows: [
      { id: 'TSK-215', name: 'Погодити фінальну редакцію договору з ВестЛогістик', owner: 'Ірина М.', status: 'В роботі', statusColor: 'bg-blue-100 text-blue-800', value: 'До 18:00' },
      { id: 'TSK-216', name: 'Провести онбординг-дзвінок для Студії «Норд»', owner: 'Олександра К.', status: 'Виконано', statusColor: 'bg-emerald-100 text-emerald-800', value: 'Сьогодні' },
      { id: 'TSK-217', name: 'Перевірити інтеграцію вебхуків Telegram', owner: 'Андрій П.', status: 'Високий', statusColor: 'bg-rose-100 text-rose-800', value: 'Завтра' },
    ],
  },
  projects: {
    actionLabel: '+ Новий проєкт',
    kpis: [
      { label: 'Активні проєкти', value: '7', delta: '5 у графіку' },
      { label: 'Середній прогрес', value: '68%', delta: 'Етап впровадження' },
      { label: 'Задіяно спеціалістів', value: '10', delta: 'Завантаження 82%' },
    ],
    rows: [
      { id: 'PRJ-14', name: 'Міграція CRM для АгроТех Сервіс', owner: 'Андрій П.', status: '75% готово', statusColor: 'bg-blue-100 text-blue-800', value: 'Дедлайн: 05.12' },
      { id: 'PRJ-15', name: 'Налаштування аналітики для ВестЛогістик', owner: 'Олександра К.', status: 'Старт', statusColor: 'bg-amber-100 text-amber-800', value: 'Дедлайн: 12.12' },
      { id: 'PRJ-16', name: 'Автоматизація білінгу для Норд', owner: 'Ірина М.', status: 'Завершено', statusColor: 'bg-emerald-100 text-emerald-800', value: 'Здано вчасно' },
    ],
  },
  calendar: {
    actionLabel: '+ Запланувати подію',
    kpis: [
      { label: 'Зустрічі сьогодні', value: '4', delta: 'Наступна о 15:00' },
      { label: 'Дзвінки з клієнтами', value: '9', delta: 'На цьому тижні' },
      { label: 'Вільні слоти', value: '3 год', delta: 'До кінця дня' },
    ],
    rows: [
      { id: 'CAL-01', name: 'Демонстрація продукту — ТОВ «Гроно»', owner: 'Олександра К.', status: 'Сьогодні', statusColor: 'bg-blue-100 text-blue-800', value: '15:00 – 15:45' },
      { id: 'CAL-02', name: 'Щотижнева синхронізація команди', owner: 'Андрій П.', status: 'Підтверджено', statusColor: 'bg-emerald-100 text-emerald-800', value: '17:00 – 17:30' },
      { id: 'CAL-03', name: 'Узгодження бюджету проєкту PRJ-14', owner: 'Ірина М.', status: 'Завтра', statusColor: 'bg-amber-100 text-amber-800', value: '11:00 – 11:45' },
    ],
  },
  documents: {
    actionLabel: '+ Завантажити документ',
    kpis: [
      { label: 'Документів у базі', value: '412', delta: '18 шаблонів' },
      { label: 'На підписі (ЕЦП)', value: '4', delta: 'Очікують клієнта' },
      { label: 'Підписано за місяць', value: '27', delta: '100% без повернень' },
    ],
    rows: [
      { id: 'DOC-301', name: 'Договір про надання SaaS-послуг №408', owner: 'Олександра К.', status: 'На підписі', statusColor: 'bg-amber-100 text-amber-800', value: 'PDF • 1.1 МБ' },
      { id: 'DOC-302', name: 'Акт виконаних робіт — АгроТех Сервіс', owner: 'Ірина М.', status: 'Підписано', statusColor: 'bg-emerald-100 text-emerald-800', value: 'PDF • 640 КБ' },
      { id: 'DOC-303', name: 'Комерційна пропозиція (тариф Business)', owner: 'Андрій П.', status: 'Надіслано', statusColor: 'bg-blue-100 text-blue-800', value: 'DOCX • 490 КБ' },
    ],
  },
  invoices: {
    actionLabel: '+ Виставити рахунок',
    kpis: [
      { label: 'Виставлено за місяць', value: '449 000 ₴', delta: '16 рахунків' },
      { label: 'Оплачено вчасно', value: '88%', delta: '394 200 ₴' },
      { label: 'Очікують оплати', value: '54 800 ₴', delta: '3 активні рахунки' },
    ],
    rows: [
      { id: 'INV-881', name: 'Рахунок №881 — АгроТех Сервіс', owner: 'Бухгалтерія', status: 'Оплачено', statusColor: 'bg-emerald-100 text-emerald-800', value: '120 000 ₴' },
      { id: 'INV-882', name: 'Рахунок №882 — Студія «Норд»', owner: 'Бухгалтерія', status: 'Очікує', statusColor: 'bg-amber-100 text-amber-800', value: '32 000 ₴' },
      { id: 'INV-883', name: 'Рахунок №883 — ВестЛогістик', owner: 'Бухгалтерія', status: 'Виставлено', statusColor: 'bg-blue-100 text-blue-800', value: '22 800 ₴' },
    ],
  },
  payments: {
    actionLabel: '+ Зафіксувати платіж',
    kpis: [
      { label: 'Надходження (місяць)', value: '394 200 ₴', delta: '+11% до жовтня' },
      { label: 'Операційні витрати', value: '142 500 ₴', delta: 'У межах бюджету' },
      { label: 'Чистий баланс', value: '+251 700 ₴', delta: 'Касового розриву немає' },
    ],
    rows: [
      { id: 'PAY-612', name: 'Безготівковий переказ — АгроТех Сервіс', owner: 'Банк-клієнт', status: 'Зараховано', statusColor: 'bg-emerald-100 text-emerald-800', value: '+120 000 ₴' },
      { id: 'PAY-611', name: 'Оплата хмарної інфраструктури', owner: 'Адміністратор', status: 'Списано', statusColor: 'bg-slate-100 text-slate-700', value: '-18 400 ₴' },
      { id: 'PAY-610', name: 'Аванс за впровадження — ВестЛогістик', owner: 'Банк-клієнт', status: 'Очікується', statusColor: 'bg-amber-100 text-amber-800', value: '+42 500 ₴' },
    ],
  },
  team: {
    actionLabel: '+ Запросити учасника',
    kpis: [
      { label: 'Активні учасники', value: '12 / 15', delta: 'Тариф Business' },
      { label: 'Адміністратори', value: '2', delta: 'Увімкнено MFA' },
      { label: 'Очікують запрошення', value: '1', delta: 'Email надіслано' },
    ],
    rows: [
      { id: 'USR-01', name: 'Андрій П. — Team Lead / Адміністратор', owner: 'Повний доступ', status: 'Онлайн', statusColor: 'bg-emerald-100 text-emerald-800', value: 'MFA увімкн.' },
      { id: 'USR-02', name: 'Олександра К. — Менеджер продажів', owner: 'Продажі та клієнти', status: 'Онлайн', statusColor: 'bg-emerald-100 text-emerald-800', value: '48 угод' },
      { id: 'USR-03', name: 'Ірина М. — Проєктний менеджер', owner: 'Операції та документи', status: 'На зустрічі', statusColor: 'bg-amber-100 text-amber-800', value: '7 проєктів' },
    ],
  },
  settings: {
    actionLabel: 'Зберегти конфігурацію',
    kpis: [
      { label: 'Підключені інтеграції', value: '5', delta: 'Telegram, Email, API' },
      { label: 'Резервне копіювання', value: 'Щодня', delta: 'Останнє: 03:00' },
      { label: 'Рівень доступності', value: 'WCAG 2.2 AA', delta: 'Адаптивний режим' },
    ],
    rows: [
      { id: 'CFG-01', name: 'Двофакторна автентифікація (MFA)', owner: 'Безпека', status: 'Увімкнено', statusColor: 'bg-emerald-100 text-emerald-800', value: 'Обов’язково' },
      { id: 'CFG-02', name: 'Сповіщення про нові ліди в Telegram', owner: 'Інтеграції', status: 'Активно', statusColor: 'bg-blue-100 text-blue-800', value: 'Webhook OK' },
      { id: 'CFG-03', name: 'Синхронізація профілю адаптації', owner: 'Інтерфейс', status: 'Локально', statusColor: 'bg-slate-100 text-slate-700', value: 'localStorage' },
    ],
  },
};

export function ModuleWorkspace({
  module,
  totalClicks,
  passiveStats,
}: ModuleWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const content = MODULE_CONTENT[module.id] ?? MODULE_CONTENT.dashboard;
  const filteredRows = content.rows.filter(
    (row) =>
      row.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.owner.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleQuickAction = () => {
    setActionMessage(`Виконано дію «${content.actionLabel}» у модулі «${module.title}»`);
    setTimeout(() => setActionMessage(null), 2500);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-block text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 mb-2">
            {module.category}
          </span>
          <h2 className="text-2xl font-bold text-slate-900">{module.title}</h2>
          <p className="text-sm text-slate-600 mt-1">{module.description}</p>
        </div>
        <button
          type="button"
          onClick={handleQuickAction}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {content.actionLabel}
        </button>
      </div>

      {actionMessage && (
        <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          ✓ {actionMessage}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {content.kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="bg-slate-50 border border-slate-200/80 rounded-lg p-3.5"
          >
            <p className="text-xs text-slate-500">{kpi.label}</p>
            <p className="text-xl font-bold text-slate-900 mt-1">{kpi.value}</p>
            <p className="text-xs text-blue-700 mt-0.5">{kpi.delta}</p>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Актуальні записи модуля
          </h3>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Пошук за назвою або ID..."
            className="text-xs px-3 py-1.5 rounded-md border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 w-56"
          />
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="py-2 px-3">ID</th>
                <th className="py-2 px-3">Назва</th>
                <th className="py-2 px-3">Відповідальний</th>
                <th className="py-2 px-3">Статус</th>
                <th className="py-2 px-3 text-right">Значення</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-xs text-slate-500">
                    За запитом «{searchQuery}» нічого не знайдено.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-500">
                      {row.id}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">
                      {row.name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{row.owner}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${row.statusColor}`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-800">
                      {row.value}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs text-slate-500">
        <span>
          Телеметрія DOM (FR-1): <strong>{totalClicks}</strong> click •{' '}
          <strong>{passiveStats.hovers}</strong> hover (&ge;300 мс) •{' '}
          <strong>{passiveStats.focuses}</strong> focus/blur
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          Останній сигнал: {passiveStats.lastSignal}
        </span>
      </div>
    </section>
  );
}