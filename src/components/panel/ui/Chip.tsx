import type { ReactNode } from 'react';

interface ChipProps {
  selected: boolean;
  /** En céntimos; se muestra como «+2.50». */
  extraPrice?: number;
  children: ReactNode;
  onToggle: () => void;
}

export function Chip({ selected, extraPrice, children, onToggle }: ChipProps) {
  return (
    <button type="button" className="p-chip" aria-pressed={selected} onClick={onToggle}>
      {children}
      {extraPrice ? <em>+{(extraPrice / 100).toFixed(2)}</em> : null}
    </button>
  );
}
