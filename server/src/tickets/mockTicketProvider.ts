import { MOCK_TICKET_KEY_PREFIX, MOCK_TICKET_URL_BASE } from '../constants.js';
import type { TicketProvider } from './ticketProvider.js';

// A clearly fake Jira. The key comes from the issue id, so it needs no stored counter and a repeat
// call gives the same answer.
export const createMockTicketProvider = (): TicketProvider => ({
  createEpic: async (issue) => {
    const key = `${MOCK_TICKET_KEY_PREFIX}-${issue.id}`;
    return { key, url: `${MOCK_TICKET_URL_BASE}/${key}` };
  },
});
