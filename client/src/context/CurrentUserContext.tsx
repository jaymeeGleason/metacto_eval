import { useQuery } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@feedback/shared';
import { fetchUsers } from '../api/users';
import { readStoredUserId, writeStoredUserId } from '../utils/storedUser';

interface CurrentUserValue {
  // Everyone who can be picked in the fake login.
  users: User[];
  // The logged-in user's id, or null for an anonymous visitor.
  userId: number | null;
  // The full user once the user list has loaded; null while loading or when anonymous.
  user: User | null;
  select: (userId: number | null) => void;
}

const CurrentUserContext = createContext<CurrentUserValue | null>(null);

// Fake login: remembers the chosen user in localStorage and tells the API layer who is asking.
export const CurrentUserProvider = ({ children }: { children: ReactNode }) => {
  const [selectedId, setSelectedId] = useState<number | null>(readStoredUserId);
  const { data: users = [], isSuccess } = useQuery({
    queryKey: ['users'],
    queryFn: ({ signal }) => fetchUsers(signal),
    // The user list is effectively static for a session.
    staleTime: Infinity,
  });

  // A remembered id is trusted while the list loads (so the first request is already the right user),
  // but dropped if the list shows that user is gone, e.g. after the database was reseeded.
  const isStale = isSuccess && selectedId !== null && !users.some((candidate) => candidate.id === selectedId);
  const userId = isStale ? null : selectedId;

  useEffect(() => {
    if (isStale) writeStoredUserId(null);
  }, [isStale]);

  const select = (nextId: number | null) => {
    writeStoredUserId(nextId);
    setSelectedId(nextId);
  };

  const user = users.find((candidate) => candidate.id === userId) ?? null;
  return <CurrentUserContext.Provider value={{ users, userId, user, select }}>{children}</CurrentUserContext.Provider>;
};

export const useCurrentUser = (): CurrentUserValue => {
  const value = useContext(CurrentUserContext);
  if (!value) throw new Error('useCurrentUser must be used inside <CurrentUserProvider>');
  return value;
};
