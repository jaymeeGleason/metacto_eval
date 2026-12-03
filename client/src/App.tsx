import { APP_TITLE, HEALTH_MAX_ATTEMPTS, MOCK_AI_LABEL } from './constants';
import { useHealth } from './hooks/useHealth';

export const App = () => {
  const { health, isLoading, error, attempt, retry } = useHealth();
  const isRetrying = isLoading && attempt > 1;

  return (
    <main>
      {health?.aiMode === 'mock' && <p role="status">{MOCK_AI_LABEL}</p>}
      <h1>{APP_TITLE}</h1>
      {isLoading && !isRetrying && <p>Checking API...</p>}
      {isRetrying && (
        <p role="status">
          API not responding, retrying (attempt {attempt} of {HEALTH_MAX_ATTEMPTS})...
        </p>
      )}
      {error && (
        <div role="alert">
          <p>API unreachable: {error}</p>
          <button type="button" onClick={retry}>
            Retry
          </button>
        </div>
      )}
      {health && (
        <p>
          API status: {health.status}, database: {health.database}
        </p>
      )}
    </main>
  );
};
