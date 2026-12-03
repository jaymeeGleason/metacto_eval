import type { Issue } from '@feedback/shared';
import { IssueRow } from './IssueRow';

const COLUMNS = ['Issue', 'Demand', 'Status', 'Priority', 'Ticket', 'Updated', ''] as const;

interface IssuesTableProps {
  issues: Issue[];
  supportedIssueIds: number[];
  canSupport: boolean;
  // The issue whose "Me too" request is in flight, so only its button is disabled.
  pendingSupportIssueId: number | null;
  onToggleSupport: (issueId: number, supported: boolean) => void;
}

// Rows keep the server's order (demand, then priority): the screen never sorts again.
export const IssuesTable = ({
  issues,
  supportedIssueIds,
  canSupport,
  pendingSupportIssueId,
  onToggleSupport,
}: IssuesTableProps) => (
  <table>
    <thead>
      <tr>
        {COLUMNS.map((column, index) => (
          <th key={index} scope="col">
            {column}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {issues.map((issue) => (
        <IssueRow
          key={issue.id}
          issue={issue}
          columnCount={COLUMNS.length}
          canSupport={canSupport}
          isSupported={supportedIssueIds.includes(issue.id)}
          isSupportPending={pendingSupportIssueId === issue.id}
          onToggleSupport={(supported) => onToggleSupport(issue.id, supported)}
        />
      ))}
    </tbody>
  </table>
);
