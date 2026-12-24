import { create } from 'zustand';
import { fadePage } from './motion';
import { safeStorage } from './storage';

export type ThemeChoice = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'guardian.theme'; // Also read by public/theme.js.
const systemDark = () => matchMedia('(prefers-color-scheme: dark)');

interface ThemeState {
  choice: ThemeChoice;
  choose: (choice: ThemeChoice) => void;
}

function readChoice(): ThemeChoice {
  const stored = safeStorage.get(STORAGE_KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

function themeOf(choice: ThemeChoice): 'light' | 'dark' {
  const isDark = choice === 'dark' || (choice === 'system' && systemDark().matches);
  return isDark ? 'dark' : 'light';
}

function apply(): void {
  const page = document.documentElement.dataset;
  if (page.theme !== themeOf(useTheme.getState().choice)) {
    fadePage(() => {
      // Reads the choice again, because it can change before the page starts to fade.
      page.theme = themeOf(useTheme.getState().choice);
    });
  }
}

export const useTheme = create<ThemeState>((set) => ({
  choice: readChoice(),
  choose: (choice) => {
    safeStorage.set(STORAGE_KEY, choice);
    set({ choice });
    apply();
  },
}));

export function followSystemTheme(): void {
  systemDark().addEventListener('change', apply);
}
