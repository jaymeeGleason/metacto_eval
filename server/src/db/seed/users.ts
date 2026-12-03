import type { UserRole } from '../../constants.js';

export interface SeedUser {
  name: string;
  role: UserRole;
}

// Two PMs (admin) and six people who raise issues. Anonymous submissions have no user row.
export const SEED_USERS: SeedUser[] = [
  { name: 'Priya Shah', role: 'admin' },
  { name: 'Marcus Lee', role: 'admin' },
  { name: 'Alice Nguyen', role: 'user' },
  { name: 'Ben Carter', role: 'user' },
  { name: 'Carla Gomez', role: 'user' },
  { name: 'Dev Patel', role: 'user' },
  { name: 'Elena Rossi', role: 'user' },
  { name: 'Frank Okafor', role: 'user' },
];
