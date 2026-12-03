// Het adres van de opslagdienst (de Worker). Leeg zolang die nog niet is uitgerold;
// de pagina werkt dan alleen met voorbeelddata via ?demo=1.
// Dit is geen geheim: zonder paginacode en wachtwoord geeft de dienst niets terug.
// Vul je het adres in, zet het exacte adres dan ook in connect-src in vite.config.js en in de
// verwachte CSP in .github/workflows/site.yml.
export const API = '';
