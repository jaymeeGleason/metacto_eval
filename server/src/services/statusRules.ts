import { AUTO_BACKLOG_FROM_STATUSES } from '../constants.js';
import type { IssueStatus } from '../constants.js';

// Creating the epic ticket moves an issue into the backlog, but never backwards: an issue that is
// already PLANNED or later keeps its status.
export const statusAfterTicket = (current: IssueStatus): IssueStatus =>
  AUTO_BACKLOG_FROM_STATUSES.includes(current) ? 'IN_BACKLOG' : current;
