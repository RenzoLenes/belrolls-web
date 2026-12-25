import type { ReportRange } from '../stores/reports-store';

type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

const FALLBACK_ERROR = 'No se pudo exportar el Excel';

// 'attachment; filename="x.xlsx"' (o filename*=UTF-8''x.xlsx) → 'x.xlsx'.
function filenameFrom(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header);
  if (star) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''));
    } catch {
      // Si viene mal codificado se usa el filename simple.
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}

async function serverMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    return typeof body.error === 'string' && body.error ? body.error : FALLBACK_ERROR;
  } catch {
    return FALLBACK_ERROR;
  }
}

// Baja el Excel del rango y lo guarda con el nombre que manda el servidor.
// Si el servidor lo rechaza, lanza Error con su mensaje (el store lo vuelve aviso).
export async function downloadExport(range: ReportRange, fetchImpl: FetchLike = fetch): Promise<void> {
  const query = new URLSearchParams({ from: range.from, to: range.to });
  let res: Response;
  try {
    res = await fetchImpl(`/api/panel/export?${query}`, { credentials: 'same-origin' });
  } catch {
    throw new Error(FALLBACK_ERROR);
  }
  if (!res.ok) throw new Error(await serverMessage(res));

  const blob = await res.blob();
  const name =
    filenameFrom(res.headers.get('content-disposition')) ?? `belrolls-ventas-${range.from}-a-${range.to}.xlsx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    // Se libera después del clic: el navegador ya tomó la descarga.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
