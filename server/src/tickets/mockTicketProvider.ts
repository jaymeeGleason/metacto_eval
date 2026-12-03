import { MOCK_TICKET_KEY_PREFIX, MOCK_TICKET_URL_BASE } from '../constants.js';
import type { Ticket, TicketProvider } from './ticketProvider.js';

// The key comes from the issue id, so it needs no stored counter and a repeat call gives the same answer.
// Exported so the demo seed can create tickets that look exactly like the ones the button creates.
export const mockTicketFor = (issueId: number): Ticket => {
  const key = `${MOCK_TICKET_KEY_PREFIX}-${issueId}`;
  return { key, url: `${MOCK_TICKET_URL_BASE}/${key}` };
};

// A clearly fake Jira.
export const createMockTicketProvider = (): TicketProvider => ({
  createEpic: async (issue) => mockTicketFor(issue.id),
});
