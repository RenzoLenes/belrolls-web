// Montos en céntimos enteros → «S/ 1,234.50».
export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  const soles = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const rest = (abs % 100).toString().padStart(2, '0');
  return `${sign}S/ ${soles}.${rest}`;
}

export type SolesInput = { ok: true; cents: number } | { ok: false; error: string };

// Lo que escribe el admin en soles → céntimos enteros. Acepta punto o coma («21.5», «21,50», «21»)
// y un «S/» delante. Se arma con enteros (soles * 100 + céntimos) para no caer en 434.99999.
export function parseSolesInput(text: string): SolesInput {
  const clean = text.trim().replace(/^S\/\s*/i, '');
  if (!clean) return { ok: false, error: 'Escribe el precio' };
  if (/^-\s*\d/.test(clean)) return { ok: false, error: 'El precio no puede ser negativo' };
  if (/^\d+[.,]\d{3,}$/.test(clean)) return { ok: false, error: 'Usa como máximo 2 decimales' };
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(clean);
  if (!m) return { ok: false, error: 'Escribe un monto válido, por ejemplo 21.50' };
  const soles = Number.parseInt(m[1], 10);
  const cents = Number.parseInt((m[2] ?? '').padEnd(2, '0'), 10);
  const total = soles * 100 + cents;
  if (!Number.isSafeInteger(total)) return { ok: false, error: 'Escribe un monto válido, por ejemplo 21.50' };
  return { ok: true, cents: total };
}
