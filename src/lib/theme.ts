import { create } from 'zustand';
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

function apply(choice: ThemeChoice): void {
  const dark = choice === 'dark' || (choice === 'system' && systemDark().matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}

export const useTheme = create<ThemeState>((set) => ({
  choice: readChoice(),
  choose: (choice) => {
    safeStorage.set(STORAGE_KEY, choice);
    apply(choice);
    set({ choice });
  },
}));

export function followSystemTheme(): void {
  systemDark().addEventListener('change', () => apply(useTheme.getState().choice));
}
