import { ANONYMOUS_NAME, FEEDBACK_DESCRIPTION_MAX, FEEDBACK_TITLE_MAX, SUBMITTER_NAME_MAX } from '@feedback/shared';
import type { SubmitFeedbackRequest } from '@feedback/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { submitFeedback } from '../api/feedback';
import { useCurrentUser } from '../context/CurrentUserContext';
import { ISSUES_QUERY_KEY } from '../hooks/useIssues';

interface FormErrors {
  title?: string;
  description?: string;
}

// Everyone is anonymous unless they type a name, even when logged in (the name is what is stored).
const toRequest = (name: string, title: string, description: string): SubmitFeedbackRequest => {
  const submitterName = name.trim();
  const isAnonymous = submitterName === '' || submitterName.toLowerCase() === ANONYMOUS_NAME.toLowerCase();
  return { title: title.trim(), description: description.trim(), ...(isAnonymous ? {} : { submitterName }) };
};

export const SubmitPage = () => {
  const { userId } = useCurrentUser();
  const queryClient = useQueryClient();
  const [name, setName] = useState(ANONYMOUS_NAME);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});

  const submission = useMutation({
    mutationFn: (request: SubmitFeedbackRequest) => submitFeedback(request, { userId }),
    onSuccess: () => {
      setName(ANONYMOUS_NAME);
      setTitle('');
      setDescription('');
      // A new request changes the issues list (and its counts).
      return queryClient.invalidateQueries({ queryKey: [ISSUES_QUERY_KEY] });
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: FormErrors = {
      ...(title.trim() === '' && { title: 'Title is required' }),
      ...(description.trim() === '' && { description: 'Description is required' }),
    };
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    submission.mutate(toRequest(name, title, description));
  };

  // Editing after a success or failure means that message is out of date.
  const edit = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    submission.reset();
  };

  return (
    <section>
      <h2>Submit feedback</h2>
      <form onSubmit={handleSubmit} noValidate>
        <div>
          <label htmlFor="feedback-name">Your name</label>
          <input
            id="feedback-name"
            value={name}
            maxLength={SUBMITTER_NAME_MAX}
            onChange={(event) => edit(setName)(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="feedback-title">Title</label>
          <input
            id="feedback-title"
            value={title}
            maxLength={FEEDBACK_TITLE_MAX}
            aria-invalid={errors.title !== undefined}
            onChange={(event) => edit(setTitle)(event.target.value)}
          />
          {errors.title && <p className="field-error">{errors.title}</p>}
        </div>
        <div>
          <label htmlFor="feedback-description">Description</label>
          <textarea
            id="feedback-description"
            value={description}
            rows={5}
            maxLength={FEEDBACK_DESCRIPTION_MAX}
            aria-invalid={errors.description !== undefined}
            onChange={(event) => edit(setDescription)(event.target.value)}
          />
          {errors.description && <p className="field-error">{errors.description}</p>}
        </div>
        <button type="submit" disabled={submission.isPending}>
          Submit
        </button>
      </form>

      {submission.isSuccess && <p role="status">Thanks, your feedback was submitted.</p>}
      {submission.error && <p role="alert">Could not submit: {submission.error.message}</p>}
    </section>
  );
};
