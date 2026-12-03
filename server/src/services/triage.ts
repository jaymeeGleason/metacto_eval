import type { Queryable } from '../db/pool.js';
import { insertIssue } from '../repositories/issueRepo.js';

// STUB: decides which issue a new request belongs to.
//
// For now every request becomes its own new issue. The AI triage chunk replaces this function with
// the real pipeline (extract the customer need, find candidate duplicates, attach to an existing
// issue or create a new one). Callers only depend on this signature, so nothing else changes.
export const assignToIssue = (db: Queryable, request: { title: string; description: string }): Promise<number> =>
  insertIssue(db, request);
