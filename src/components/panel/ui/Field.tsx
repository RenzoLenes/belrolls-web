import { useId, type InputHTMLAttributes } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Field({ label, hint, error, id, className, ...rest }: FieldProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const hintId = `${inputId}-hint`;
  const errId = `${inputId}-err`;
  const described = [error ? errId : null, hint ? hintId : null].filter(Boolean).join(' ');
  return (
    <div className="p-field">
      <label htmlFor={inputId}>{label}</label>
      <input
        {...rest}
        id={inputId}
        className={['p-input', error && 'p-input--error', className].filter(Boolean).join(' ')}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={described || undefined}
      />
      {error && (
        <p id={errId} className="p-field__msg p-field__msg--error">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="p-field__msg">
          {hint}
        </p>
      )}
    </div>
  );
}
