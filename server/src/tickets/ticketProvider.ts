export interface Ticket {
  key: string;
  url: string;
}

// Creates an epic in a ticket system. Only the mock exists today; a real Jira provider can implement
// this same interface later without touching the rest of the app.
export interface TicketProvider {
  createEpic: (issue: { id: number; title: string }) => Promise<Ticket>;
}
