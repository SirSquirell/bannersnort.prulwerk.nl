import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// De CSP van de gebouwde site. Alleen in de build: de React-plugin zet in dev een inline script neer.
// Stijlen mogen inline omdat Material UI (emotion) ze zo invoegt (besloten 3 december).
// connect-src: 'self' en het exacte adres van de dienst uit src/config.js (geen jokerteken). Verander je
// dat adres, dan ook hier en in de verwachte CSP in .github/workflows/site.yml.
// img-src met data: alleen voor het portret van de held: de dienst stuurt het als base64-JPEG en de site
// maakt er pas een data:image/jpeg-URL van als het strikt base64 is (portraitUrl in src/api.js). De bundel
// zelf bevat geen enkele data:-URI (assetsInlineLimit: 0).
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self' https://bannersnort-api.prijswacht-worker.workers.dev",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function cspPlugin() {
  return {
    name: 'bannersnort-csp',
    apply: 'build',
    // Direct na <meta charset>, vóór elk script en elke stylesheet: een CSP in een meta-tag geldt
    // alleen voor wat erna komt.
    transformIndexHtml(html) {
      const tag = `<meta http-equiv="Content-Security-Policy" content="${CSP}">`;
      if (!html.includes('<meta charset="utf-8">')) throw new Error('cspPlugin: <meta charset="utf-8"> niet gevonden');
      return html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n${tag}`);
    },
  };
}

export default defineConfig({
  // Relatief, zodat de build werkt op het eigen domein en onder een Pages-pad.
  base: './',
  plugins: [react(), cspPlugin()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0, // geen data:-lettertypes of -beelden; alles als eigen bestand
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // React en MUI apart, zodat een wijziging in de site niet de hele bundel opnieuw laat laden.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'mui', test: /node_modules[\\/](@mui|@emotion|@popperjs|react-transition-group|react-is|stylis|hoist-non-react-statics|@babel[\\/]runtime|clsx|prop-types)[\\/]/ },
            { name: 'color', test: /node_modules[\\/]@material[\\/]/ },
          ],
        },
      },
    },
  },
});
