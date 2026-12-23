type Props =
  | { kind: 'payment'; value: 'pending' | 'paid' }
  | { kind: 'delivery'; value: 'pending' | 'on_the_way' | 'delivered' }
  | { kind: 'voided'; value?: undefined }
  | { kind: 'late'; value?: undefined };

// Texto y color de cada estado (design system §6).
function describe(p: Props): { text: string; tone: 'ok' | 'warn' | 'info' | 'void' } {
  if (p.kind === 'voided') return { text: 'Anulado', tone: 'void' };
  // R20: abierto (sin pagar o sin entregar) con la fecha de entrega ya pasada.
  if (p.kind === 'late') return { text: 'Atrasado', tone: 'warn' };
  if (p.kind === 'payment') {
    return p.value === 'paid' ? { text: 'Pagado', tone: 'ok' } : { text: 'Pago pendiente', tone: 'warn' };
  }
  if (p.value === 'delivered') return { text: 'Entregado', tone: 'ok' };
  if (p.value === 'on_the_way') return { text: 'En camino', tone: 'info' };
  return { text: 'Por entregar', tone: 'warn' };
}

export function StatusBadge(props: Props) {
  const { text, tone } = describe(props);
  return <span className={`p-badge p-badge--${tone}`}>{text}</span>;
}
