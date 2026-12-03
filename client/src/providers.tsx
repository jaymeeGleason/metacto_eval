import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { CurrentUserProvider } from './context/CurrentUserContext';

interface ProvidersProps {
  children: ReactNode;
  // Tests pass their own client (no retries); the app creates one.
  queryClient?: QueryClient;
}

export const Providers = ({ children, queryClient }: ProvidersProps) => {
  // One retry rides out a blip without making a real outage take long to show.
  const [defaultClient] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }));
  return (
    <QueryClientProvider client={queryClient ?? defaultClient}>
      <CurrentUserProvider>{children}</CurrentUserProvider>
    </QueryClientProvider>
  );
};
