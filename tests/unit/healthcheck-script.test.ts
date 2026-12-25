import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// El proyecto no trae @types/node propios: los módulos de Node se usan con un tipo mínimo.
type Server = { listen(port: number, host: string, cb: () => void): void; close(cb: () => void): void; address(): { port: number } };
type Http = { createServer(handler: (req: { url: string }, res: { writeHead(s: number): void; end(b: string): void }) => void): Server };
type ExecFile = (file: string, args: string[], options: object, cb: (err: { code?: number } | null) => void) => void;
const http = (await import('node:http' as string)) as Http;
const { execFile } = (await import('node:child_process' as string)) as { execFile: ExecFile };
const proc = (globalThis as unknown as { process: { execPath: string; env: Record<string, string> } }).process;

// Corre scripts/healthcheck.mjs contra el puerto dado y devuelve su código de salida.
const runCheck = (port: number) =>
  new Promise<number>((resolve) => {
    execFile(proc.execPath, ['scripts/healthcheck.mjs'], { env: { ...proc.env, PORT: String(port) } }, (err) =>
      resolve(err ? (err.code ?? 1) : 0),
    );
  });

// Chequeo que usan Docker y Coolify: sale con 0 solo si /api/health responde 200.
describe('scripts/healthcheck.mjs', () => {
  let status = 200;
  let lastUrl = '';
  let server: Server;
  let port: number;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      lastUrl = req.url;
      res.writeHead(status);
      res.end('x');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = server.address().port;
  });
  afterAll(async () => new Promise<void>((resolve) => server.close(() => resolve())));

  it('con 200 en /api/health sale con 0', async () => {
    status = 200;
    expect(await runCheck(port)).toBe(0);
    expect(lastUrl).toBe('/api/health');
  });

  it('con 503 sale con 1', async () => {
    status = 503;
    expect(await runCheck(port)).toBe(1);
  });

  it('sin nadie escuchando sale con 1', async () => {
    expect(await runCheck(1)).toBe(1);
  });
});
