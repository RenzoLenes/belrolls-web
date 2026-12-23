interface SwitchProps {
  checked: boolean;
  /** Nombre accesible fijo, por ejemplo «Visible: Clásico». El estado va en aria-checked. */
  label: string;
  /** Texto visible de cada estado, por ejemplo «Visible» / «Oculto». */
  onText: string;
  offText: string;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

// Interruptor de encendido y apagado (visible, activo). Pinta el cambio al tocarlo.
export function Switch({ checked, label, onText, offText, disabled, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      className="p-switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="p-switch__track" aria-hidden="true">
        <span className="p-switch__thumb" />
      </span>
      <span className="p-switch__text">{checked ? onText : offText}</span>
    </button>
  );
}
