// Teléfono peruano: acepta varias formas y guarda «+51» + 9 dígitos.
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!/^[\d\s+\-().]*$/.test(trimmed)) return null;
  let digits = trimmed.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('51')) digits = digits.slice(2);
  if (digits.length !== 9) return null;
  // «+52 933632662» llega como 11 dígitos con prefijo ≠ 51: ya quedó fuera arriba.
  return `+51${digits}`;
}

export function isValidDni(input: string): boolean {
  return /^\d{8}$/.test(input);
}
