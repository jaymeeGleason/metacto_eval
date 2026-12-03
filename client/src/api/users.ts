import { API_ROUTES } from '@feedback/shared';
import type { User, UsersResponse } from '@feedback/shared';
import { apiRequest } from './http';

export const fetchUsers = async (signal?: AbortSignal): Promise<User[]> =>
  (await apiRequest<UsersResponse>(API_ROUTES.USERS, { signal })).users;
