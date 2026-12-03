import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Roboto is de broodletter: latin, alleen de gewichten die de site gebruikt.
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-700.css';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { store } from './api.js';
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

// Laatste vangnet, buiten het thema: alleen als de app zelf omvalt. Zonder kleuren of stijl.
function RootCrash() {
  const signOut = () => { store.del('bs.token'); window.location.reload(); };
  return (
    <main style={{ padding: 24, maxWidth: 480, fontFamily: 'Roboto, system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '1.25rem' }}>{T.crash.title}</h1>
      <p>{T.crash.text}</p>
      <button type="button" onClick={() => window.location.reload()}>{T.tryAgain}</button>{' '}
      <button type="button" onClick={signOut}>{T.logOut}</button>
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
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
