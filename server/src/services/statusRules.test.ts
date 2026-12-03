import { describe, expect, it } from 'vitest';
import { AUTO_BACKLOG_FROM_STATUSES, ISSUE_STATUSES } from '../constants.js';
import { statusAfterTicket } from './statusRules.js';

describe('statusAfterTicket', () => {
  it.each(AUTO_BACKLOG_FROM_STATUSES)('moves %s to IN_BACKLOG', (status) => {
    expect(statusAfterTicket(status)).toBe('IN_BACKLOG');
  });

  // Includes IN_BACKLOG itself, and every later status, so nothing is ever moved backwards.
  it.each(ISSUE_STATUSES.filter((status) => !AUTO_BACKLOG_FROM_STATUSES.includes(status)))(
    'leaves %s as it is',
    (status) => {
      expect(statusAfterTicket(status)).toBe(status);
    },
  );
});
