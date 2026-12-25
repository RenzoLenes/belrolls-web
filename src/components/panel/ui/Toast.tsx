import { Check, X } from 'lucide-react';
import { useStore } from 'zustand';
import { toastStore } from '../stores/toast-store';

interface ToastProps {
  kind: 'ok' | 'error';
  text: string;
  action?: { label: string; run: () => void };
  onDismiss: () => void;
}

export function Toast({ kind, text, action, onDismiss }: ToastProps) {
  return (
    <div className={`p-toast p-toast--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <span className="p-toast__ic" aria-hidden="true">
        {kind === 'ok' ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
      </span>
      <span className="p-toast__text">{text}</span>
      {action && (
        <button
          type="button"
          className="p-toast__action"
          onClick={() => {
            action.run();
            onDismiss();
          }}
        >
          {action.label}
        </button>
      )}
      <button type="button" className="p-toast__close" aria-label="Cerrar aviso" onClick={onDismiss}>
        <X size={16} />
      </button>
    </div>
  );
}

// Lee de toast-store; va una sola vez en PanelLayout.
export function ToastViewport() {
  const toasts = useStore(toastStore, (s) => s.toasts);
  return (
    <div className="p-toasts">
      {toasts.map((t) => (
        <Toast key={t.id} kind={t.kind} text={t.text} action={t.action} onDismiss={() => toastStore.getState().dismiss(t.id)} />
      ))}
    </div>
  );
}
