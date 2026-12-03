// Het adres van de opslagdienst (de Worker), zonder slash aan het eind.
// Dit is geen geheim: zonder paginacode en wachtwoord geeft de dienst niets terug.
// Verander je het adres, zet het exacte adres dan ook in connect-src in vite.config.js en in de
// verwachte CSP in .github/workflows/site.yml.
export const API = 'https://bannersnort-api.prijswacht-worker.workers.dev';
