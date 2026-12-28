import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Roboto is de broodletter: latin, alleen de gewichten die de site gebruikt.
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import App from './App.jsx';
import Visitor from './Visitor.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { store } from './api.js';
import { forgetShare, isShared, sharedToken } from './share.js';
import { T } from './text.js';

// In een frame van een andere site: niets tekenen, alleen één regel tekst (tegen clickjacking).
// Een CSP in een meta-tag kan frame-ancestors niet zetten, dus dit is de rem.
function framed() {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

// Een deellink (#share=) opent de site als kijker. Wordt zo'n link in een open tabblad geplakt, of gaat de kijker terug, dan verandert
// alleen het fragment: opnieuw laden, zodat er niets van de ene pagina in de andere achterblijft.
const shared = isShared();
window.addEventListener('hashchange', () => { if (shared || isShared()) window.location.reload(); });

// Laatste vangnet, buiten het thema: alleen als de app zelf omvalt. Zonder kleuren of stijl.
function RootCrash() {
  const signOut = () => { store.del('bs.token'); forgetShare(); window.location.reload(); };
  return (
    <main style={{ padding: 24, maxWidth: 480, fontFamily: 'Roboto, system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '1.25rem' }}>{T.crash.title}</h1>
      <p>{T.crash.text}</p>
      <button type="button" onClick={() => window.location.reload()}>{T.tryAgain}</button>{' '}
      {/* Een kijker kan zelf ingelogd zijn: wat er mis is met andermans data, mag hem niet uitloggen. */}
      {shared ? <a href="./">{T.home.title}</a> : <button type="button" onClick={signOut}>{T.logOut}</button>}
    </main>
  );
}

const root = document.getElementById('root');
if (framed()) {
  const line = document.createElement('p');
  line.textContent = T.framed;
  root.replaceChildren(line);
} else {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary fallback={<RootCrash />}>
        {shared ? <Visitor token={sharedToken()} /> : <App />}
      </ErrorBoundary>
    </StrictMode>,
  );
}
