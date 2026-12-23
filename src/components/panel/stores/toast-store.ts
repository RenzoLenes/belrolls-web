import { createStore } from 'zustand/vanilla';

// Avisos del panel. Los de éxito se van solos a los 5 s; los de error esperan a que se cierren.
export interface ToastItem {
  id: string;
  kind: 'ok' | 'error';
  text: string;
  action?: { label: string; run: () => void };
}

interface ToastState {
  toasts: ToastItem[];
  push: (t: Omit<ToastItem, 'id'>) => string;
  dismiss: (id: string) => void;
}

export const OK_TOAST_MS = 5000;
let seq = 0;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const toastStore = createStore<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    const id = `t${++seq}`;
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }));
    if (t.kind === 'ok') timers.set(id, setTimeout(() => get().dismiss(id), OK_TOAST_MS));
    return id;
  },
  dismiss: (id) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));
  },
}));
