'use client';

import { useRef } from 'react';
import { CRM_CATEGORIES, CRM_MODULES } from '../data/crm-modules';

interface StaticSidebarProps {
  activeModuleId: string;
  onSelectModule: (moduleId: string, event: React.MouseEvent<HTMLElement>) => void;
  onPassiveAttention?: (
    moduleId: string,
    signalType: 'hover' | 'focus',
    durationMs: number
  ) => void;
}

export function StaticSidebar({
  activeModuleId,
  onSelectModule,
  onPassiveAttention,
}: StaticSidebarProps) {
  const hoverStartRef = useRef<number | null>(null);
  const focusStartRef = useRef<number | null>(null);

  return (
    <aside className="w-64 bg-white border-r border-slate-200 p-4 overflow-y-auto">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
        Статичне меню
      </p>
      <nav className="space-y-5" aria-label="Основна навігація CRM">
        {CRM_CATEGORIES.map((category) => (
          <div key={category}>
            <h2 className="text-xs font-semibold text-slate-500 mb-1.5 px-2">
              {category}
            </h2>
            <ul className="space-y-1">
              {CRM_MODULES.filter((m) => m.category === category).map((mod) => {
                const isActive = mod.id === activeModuleId;
                return (
                  <li key={mod.id}>
                    <button
                      onClick={(e) => onSelectModule(mod.id, e)}
                      onMouseEnter={() => {
                        hoverStartRef.current = performance.now();
                      }}
                      onMouseLeave={() => {
                        if (hoverStartRef.current !== null) {
                          const duration = performance.now() - hoverStartRef.current;
                          hoverStartRef.current = null;
                          onPassiveAttention?.(mod.id, 'hover', duration);
                        }
                      }}
                      onFocus={() => {
                        focusStartRef.current = performance.now();
                      }}
                      onBlur={() => {
                        if (focusStartRef.current !== null) {
                          const duration = performance.now() - focusStartRef.current;
                          focusStartRef.current = null;
                          onPassiveAttention?.(mod.id, 'focus', duration);
                        }
                      }}
                      className={`w-full text-left px-3 py-2 rounded-md text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        isActive
                          ? 'bg-slate-900 text-white font-medium'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {mod.title}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}