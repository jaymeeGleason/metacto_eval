import { CURRENT_USER_STORAGE_KEY } from '../constants';

export const readStoredUserId = (): number | null => {
  const stored = localStorage.getItem(CURRENT_USER_STORAGE_KEY);
  return stored !== null && /^\d+$/.test(stored) ? Number(stored) : null;
};

export const writeStoredUserId = (userId: number | null): void => {
  if (userId === null) {
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
  } else {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, String(userId));
  }
};
