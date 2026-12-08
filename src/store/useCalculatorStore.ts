import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export const MAX_HISTORY = 10;

export interface CalculatorEntry {
  id: string;
  expression: string;
  result: string;
  at: number;
}

interface CalculatorState {
  history: CalculatorEntry[];
  addEntry: (expression: string, result: string) => void;
  clearHistory: () => void;
}

export const useCalculatorStore = create<CalculatorState>()(
  persist(
    (set) => ({
      history: [],
      addEntry: (expression, result) =>
        set((state) => {
          const top = state.history[0];
          if (top && top.expression === expression && top.result === result) return state;
          const at = Date.now();
          const entry = { id: `${at}-${Math.random().toString(36).slice(2, 8)}`, expression, result, at };
          return { history: [entry, ...state.history].slice(0, MAX_HISTORY) };
        }),
      clearHistory: () => set({ history: [] }),
    }),
    {
      name: 'tabkeep-calculator',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ history: state.history }),
    },
  ),
);
