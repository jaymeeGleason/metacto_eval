import { UNSET_PRIORITY } from '@feedback/shared';
import type { Issue } from '@feedback/shared';
import { useState } from 'react';
import { PRIORITY_LABELS, STATUS_LABELS } from '../constants';
import { IssueDetails } from './IssueDetails';
import { SupportButton } from './SupportButton';

interface IssueRowProps {
  issue: Issue;
  columnCount: number;
  // False when nobody is logged in: the "Me too" button is hidden then.
  canSupport: boolean;
  isSupported: boolean;
  isSupportPending: boolean;
  onToggleSupport: (supported: boolean) => void;
}

// One decimal at most: 4.5, 2 and 1.5, never 2.0 or 1.4999.
const formatDemand = (demandScore: number): string => String(Math.round(demandScore * 10) / 10);

export const IssueRow = ({
  issue,
  columnCount,
  canSupport,
  isSupported,
  isSupportPending,
  onToggleSupport,
}: IssueRowProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const isArchived = issue.archivedAt !== null;

  return (
    <>
      <tr className={isArchived ? 'archived' : undefined}>
        <td>
          <button type="button" className="link-button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
            {issue.title}
          </button>
        </td>
        <td>
          <span className="demand">{formatDemand(issue.demandScore)}</span>
          <small>
            {issue.feedbackCount} {issue.feedbackCount === 1 ? 'report' : 'reports'}, {issue.supportCount} me too
          </small>
        </td>
        <td>{STATUS_LABELS[issue.status]}</td>
        <td>{PRIORITY_LABELS[issue.priority ?? UNSET_PRIORITY]}</td>
        <td>
          {issue.jiraKey ? (
            <>
              <a href={issue.jiraUrl ?? undefined}>{issue.jiraKey}</a> {issue.targetDate && <span>{issue.targetDate}</span>}
            </>
          ) : (
            '-'
          )}
        </td>
        <td>{issue.updatedAt.slice(0, 10)}</td>
        <td>
          {canSupport && !isArchived && (
            <SupportButton
              pressed={isSupported}
              disabled={isSupportPending}
              onClick={() => onToggleSupport(!isSupported)}
            />
          )}
        </td>
      </tr>
      {isOpen && (
        <tr>
          <td colSpan={columnCount}>
            <IssueDetails issue={issue} />
          </td>
        </tr>
      )}
    </>
  );
};
