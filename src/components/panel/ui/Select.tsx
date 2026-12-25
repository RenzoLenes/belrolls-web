import { useId, type SelectHTMLAttributes } from 'react';

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  /** Etiqueta visible arriba del campo. */
  label?: string;
  /** Sin etiqueta visible (por ejemplo en una fila de tabla): nombre accesible. */
  ariaLabel?: string;
  options: { value: string; label: string; disabled?: boolean }[];
  error?: string;
}

// Lista desplegable con el mismo aspecto que Field.
export function Select({ label, ariaLabel, options, error, id, className, ...rest }: SelectProps) {
  const auto = useId();
  const selectId = id ?? auto;
  const errId = `${selectId}-err`;
  const control = (
    <select
      {...rest}
      id={selectId}
      aria-label={label ? undefined : ariaLabel}
      className={['p-input', 'p-select', error && 'p-input--error', className].filter(Boolean).join(' ')}
      aria-invalid={error ? 'true' : 'false'}
      aria-describedby={error ? errId : undefined}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  );
  if (!label) return control;
  return (
    <div className="p-field">
      <label htmlFor={selectId}>{label}</label>
      {control}
      {error && (
        <p id={errId} className="p-field__msg p-field__msg--error">
          {error}
        </p>
      )}
    </div>
  );
}
