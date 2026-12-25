// Chequeo de salud del contenedor, para el HEALTHCHECK de la imagen y la revisión de Coolify
// (tipo comando: `node scripts/healthcheck.mjs`). La imagen no trae curl ni wget.
// Sale con 0 si /api/health responde 200 en menos de 4 segundos; si no, con 1.
const port = process.env.PORT || '4321';

try {
  const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(4000) });
  process.exit(res.ok ? 0 : 1);
} catch {
  process.exit(1);
}
