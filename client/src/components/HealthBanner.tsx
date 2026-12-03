import { HEALTH_MAX_ATTEMPTS, MOCK_AI_LABEL } from '../constants';
import { useHealth } from '../hooks/useHealth';

// Top-of-page notices: simulated AI, and the API being slow to start or down.
export const HealthBanner = () => {
  const { health, isLoading, error, attempt, retry } = useHealth();
  const isRetrying = isLoading && attempt > 1;

  return (
    <>
      {health?.aiMode === 'mock' && (
        <p role="status" className="banner banner-mock">
          {MOCK_AI_LABEL}
        </p>
      )}
      {isRetrying && (
        <p role="status" className="banner">
          API not responding, retrying (attempt {attempt} of {HEALTH_MAX_ATTEMPTS})...
        </p>
      )}
      {error && (
        <div role="alert" className="banner banner-error">
          <p>API unreachable: {error}</p>
          <button type="button" onClick={retry}>
            Retry
          </button>
        </div>
      )}
    </>
  );
};
