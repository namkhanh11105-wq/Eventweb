import React from 'react';
import { Moon, Sparkles, Sun } from 'lucide-react';
import type { AppTheme } from './AmbientBackground';

interface ThemeControlsProps {
  theme: AppTheme;
  ambientEnabled: boolean;
  onToggleTheme: () => void;
  onToggleAmbient: () => void;
  variant?: 'navbar' | 'drawer';
  className?: string;
}

export const ThemeControls: React.FC<ThemeControlsProps> = ({
  theme,
  ambientEnabled,
  onToggleTheme,
  onToggleAmbient,
  variant = 'navbar',
  className = '',
}) => {
  const isDark = theme === 'dark';

  if (variant === 'drawer') {
    return (
      <div className={`grid grid-cols-2 gap-2 ${className}`}>
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/90 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800/75 dark:text-slate-200 dark:hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
        >
          {isDark ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Chế độ: Tối</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Chế độ: Sáng</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleAmbient}
          aria-pressed={ambientEnabled}
          className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
            ambientEnabled
              ? 'border-indigo-200 bg-indigo-50/80 text-indigo-700 hover:bg-indigo-100/80 dark:border-indigo-400/30 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30'
              : 'border-slate-200 bg-slate-50/90 text-slate-500 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800/75 dark:text-slate-400 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{ambientEnabled ? 'Nền động: Bật' : 'Nền động: Tắt'}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-0.5 p-1 rounded-xl border border-slate-200/80 bg-white/85 shadow-xs backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75 ${className}`}
    >
      <button
        type="button"
        onClick={onToggleTheme}
        title={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        aria-label={isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        {isDark ? (
          <Sun className="w-3.5 h-3.5 text-amber-300" />
        ) : (
          <Moon className="w-3.5 h-3.5 text-slate-700" />
        )}
      </button>

      <div className="w-px h-4 bg-slate-200 dark:bg-white/10" />

      <button
        type="button"
        onClick={onToggleAmbient}
        aria-pressed={ambientEnabled}
        title={ambientEnabled ? 'Tắt hiệu ứng nền động' : 'Bật hiệu ứng nền động'}
        aria-label={ambientEnabled ? 'Tắt hiệu ứng nền động' : 'Bật hiệu ứng nền động'}
        className={`inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors cursor-pointer ${
          ambientEnabled
            ? 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 dark:bg-indigo-500/25 dark:text-indigo-200 dark:hover:bg-indigo-500/35'
            : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-500 dark:hover:text-slate-200 dark:hover:bg-white/10'
        }`}
      >
        <Sparkles className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
