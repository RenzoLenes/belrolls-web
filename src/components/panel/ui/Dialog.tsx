import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

interface DialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

// Ventana modal: atrapa el foco, se cierra con Esc y devuelve el foco a quien la abrió.
// En el celular se pega al borde de abajo (ver panel.css).
export function Dialog({ open, title, subtitle, onClose, footer, children }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();
  // El fondo cierra solo si el toque empieza y termina en él: así, seleccionar texto de un
  // campo y soltar fuera de la ventana no la cierra ni pierde lo escrito.
  const downOnOverlay = useRef(false);

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const node = ref.current;
    // El foco entra al primer control del contenido; la X solo si no hay otro.
    if (node) {
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      (items.find((el) => !el.classList.contains('p-dialog__close')) ?? items[0] ?? node).focus();
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || !node) return;
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !node.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !node.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="p-overlay"
      onMouseDown={(e) => {
        downOnOverlay.current = e.target === e.currentTarget;
      }}
      onMouseUp={(e) => {
        const close = downOnOverlay.current && e.target === e.currentTarget;
        downOnOverlay.current = false;
        if (close) onClose();
      }}
    >
      <div ref={ref} className="p-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="p-dialog__head">
          <h3 id={titleId}>{title}</h3>
          <button type="button" className="p-dialog__close" aria-label="Cerrar" onClick={onClose}>
            <X size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        {subtitle && <p className="p-dialog__sub">{subtitle}</p>}
        <div className="p-dialog__body">{children}</div>
        {footer && <div className="p-dialog__foot">{footer}</div>}
      </div>
    </div>
  );
}
