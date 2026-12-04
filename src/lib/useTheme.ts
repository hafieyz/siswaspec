import { useSyncExternalStore } from 'react';
import { currentTheme, onThemeChange, type Theme } from './bridge';

/** The page theme ('light' | 'dark'), updated when the theme toggle changes it. */
export function useTheme(): Theme {
  return useSyncExternalStore((cb) => onThemeChange(() => cb()), () => currentTheme(), () => 'light');
}
