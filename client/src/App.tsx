import { APP_TITLE, MOCK_AI_LABEL } from './constants';
import { useHealth } from './hooks/useHealth';

export function App() {
  const { health, isLoading, error } = useHealth();

  return (
    <main>
      {health?.aiMode === 'mock' && <p role="status">{MOCK_AI_LABEL}</p>}
      <h1>{APP_TITLE}</h1>
      {isLoading && <p>Checking API...</p>}
      {error && <p role="alert">API unreachable: {error}</p>}
      {health && <p>API status: {health.status}</p>}
    </main>
  );
}
