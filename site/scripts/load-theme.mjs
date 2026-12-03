// Laadt src/theme via Vite, precies zoals de site hem gebruikt (zelfde code, zelfde afhankelijkheden).
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

export async function withTheme(fn) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    // material-color-utilities heeft imports zonder extensie; Vite lost die op, kale Node niet.
    ssr: { noExternal: ['@material/material-color-utilities'] },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const theme = await server.ssrLoadModule('/src/theme/index.js');
    const color = await server.ssrLoadModule('/src/theme/color.js');
    return await fn(theme, color);
  } finally {
    await server.close();
  }
}
