import type { Issue } from '@feedback/shared';
import { useIssueDetails } from '../hooks/useIssueDetails';

export const IssueDetails = ({ issue }: { issue: Issue }) => {
  const { feedback, notes, isLoading, error } = useIssueDetails(issue.id);

  if (error) return <p role="alert">Could not load details: {error.message}</p>;
  if (isLoading) return <p>Loading details...</p>;

  return (
    <div className="issue-details">
      <p>{issue.description}</p>
      <h3>Feedback</h3>
      <ul>
        {feedback?.map((item) => (
          <li key={item.id}>
            <strong>{item.title}</strong> <span>by {item.submitterName}</span>
            <p>{item.description}</p>
          </li>
        ))}
      </ul>
      {notes && notes.length > 0 && (
        <>
          <h3>Notes</h3>
          <ul>
            {notes.map((note) => (
              <li key={note.id}>
                <span>{note.authorName}</span> <span>{note.note}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};
