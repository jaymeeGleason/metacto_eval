import { describe, expect, it } from 'vitest';
import { CURRENT_USER_STORAGE_KEY } from '../constants';
import { readStoredUserId, writeStoredUserId } from './storedUser';

describe('stored user', () => {
  it('is null when nobody has logged in', () => {
    expect(readStoredUserId()).toBeNull();
  });

  it('remembers the user id', () => {
    writeStoredUserId(7);

    expect(readStoredUserId()).toBe(7);
  });

  it('forgets the user when set to null', () => {
    writeStoredUserId(7);
    writeStoredUserId(null);

    expect(readStoredUserId()).toBeNull();
    expect(localStorage.getItem(CURRENT_USER_STORAGE_KEY)).toBeNull();
  });

  it('treats a stored value that is not a number as nobody', () => {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, 'not-a-number');

    expect(readStoredUserId()).toBeNull();
  });
});
