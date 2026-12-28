import { Suspense, lazy, useEffect, useState } from 'react';
import { Installation } from './installation/Installation';

// Maps, charts and the vision libraries weigh more than the piece itself.
const Classic = lazy(() => import('./Classic'));

const wantsDashboard = () => globalThis.location?.hash === '#dashboard';

/**
 * The installation is the front door; the analytical dashboard lives behind
 * #dashboard for anyone who came for the tables rather than the piece.
 */
function App() {
  const [classic, setClassic] = useState(wantsDashboard);

  useEffect(() => {
    const sync = () => setClassic(wantsDashboard());
    globalThis.addEventListener('hashchange', sync);
    return () => globalThis.removeEventListener('hashchange', sync);
  }, []);

  useEffect(() => {
    document.title = classic ? 'Purcari Biodiversity Dashboard' : 'Purcari — Живой архив';
    document.documentElement.lang = classic ? 'en' : 'ru';
  }, [classic]);

  const open = (hash: string) => {
    globalThis.location.hash = hash;
  };

  if (!classic) return <Installation onExit={() => open('#dashboard')} />;
  return (
    <Suspense fallback={null}>
      <Classic onInstallation={() => open('')} />
    </Suspense>
  );
}

export default App;
