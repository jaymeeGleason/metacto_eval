import { FEEDBACK_DESCRIPTION_MAX, FEEDBACK_TITLE_MAX, SUBMITTER_NAME_MAX } from '@feedback/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createFakeApi } from '../test/fakeApi';
import { renderApp } from '../test/renderApp';

const openSubmitPage = (options: Parameters<typeof renderApp>[0] = {}) => {
  const rendered = renderApp({ route: '/submit', ...options });
  const fields = {
    name: () => screen.getByLabelText('Your name'),
    title: () => screen.getByLabelText('Title'),
    description: () => screen.getByLabelText('Description'),
    submit: () => screen.getByRole('button', { name: 'Submit' }),
  };
  return { ...rendered, fields };
};

const posts = (api: ReturnType<typeof createFakeApi>) => api.callsTo('POST', '/api/feedback');

describe('Submit page', () => {
  it('has a name field that starts as Anonymous, plus title and description', async () => {
    const { fields } = openSubmitPage();

    expect(await screen.findByRole('heading', { name: 'Submit feedback' })).toBeInTheDocument();
    expect(fields.name()).toHaveValue('Anonymous');
    expect(fields.title()).toHaveValue('');
    expect(fields.description()).toHaveValue('');
  });

  it('limits the fields to the lengths the server accepts', () => {
    const { fields } = openSubmitPage();

    expect(fields.name()).toHaveAttribute('maxlength', String(SUBMITTER_NAME_MAX));
    expect(fields.title()).toHaveAttribute('maxlength', String(FEEDBACK_TITLE_MAX));
    expect(fields.description()).toHaveAttribute('maxlength', String(FEEDBACK_DESCRIPTION_MAX));
  });

  it('asks for a title and a description instead of sending an empty request', async () => {
    const { api, user, fields } = openSubmitPage();

    await user.click(fields.submit());

    expect(screen.getByText('Title is required')).toBeInTheDocument();
    expect(screen.getByText('Description is required')).toBeInTheDocument();
    expect(posts(api)).toHaveLength(0);
  });

  it('treats spaces alone as empty', async () => {
    const { api, user, fields } = openSubmitPage();

    await user.type(fields.title(), '   ');
    await user.type(fields.description(), '   ');
    await user.click(fields.submit());

    expect(screen.getByText('Title is required')).toBeInTheDocument();
    expect(posts(api)).toHaveLength(0);
  });

  it('submits anonymously by default, trimming the text', async () => {
    const { api, user, fields } = openSubmitPage();

    await user.type(fields.title(), '  Dark mode ');
    await user.type(fields.description(), ' It hurts my eyes at night ');
    await user.click(fields.submit());

    expect(await screen.findByText(/your feedback was submitted/i)).toBeInTheDocument();
    expect(posts(api)).toHaveLength(1);
    // No submitterName at all means anonymous to the server.
    expect(posts(api)[0]!.body).toEqual({ title: 'Dark mode', description: 'It hurts my eyes at night' });
  });

  it('sends the name when the person types one', async () => {
    const { api, user, fields } = openSubmitPage();

    await user.clear(fields.name());
    await user.type(fields.name(), 'Dana');
    await user.type(fields.title(), 'Dark mode');
    await user.type(fields.description(), 'Please');
    await user.click(fields.submit());

    await screen.findByText(/your feedback was submitted/i);
    expect(posts(api)[0]!.body).toEqual({ title: 'Dark mode', description: 'Please', submitterName: 'Dana' });
  });

  it('stays anonymous when the name is cleared', async () => {
    const { api, user, fields } = openSubmitPage();

    await user.clear(fields.name());
    await user.type(fields.title(), 'Dark mode');
    await user.type(fields.description(), 'Please');
    await user.click(fields.submit());

    await screen.findByText(/your feedback was submitted/i);
    expect(posts(api)[0]!.body).toEqual({ title: 'Dark mode', description: 'Please' });
  });

  it('clears the form after a successful submit, ready for the next one', async () => {
    const { user, fields } = openSubmitPage();

    await user.clear(fields.name());
    await user.type(fields.name(), 'Dana');
    await user.type(fields.title(), 'Dark mode');
    await user.type(fields.description(), 'Please');
    await user.click(fields.submit());

    await screen.findByText(/your feedback was submitted/i);
    expect(fields.name()).toHaveValue('Anonymous');
    expect(fields.title()).toHaveValue('');
    expect(fields.description()).toHaveValue('');
  });

  it("shows the server's validation details, not just \"Invalid request\"", async () => {
    const api = createFakeApi();
    api.fail('POST', '/api/feedback', 400, 'Invalid request', Infinity, [
      { path: 'description', message: 'Too big: expected string to have <=5000 characters' },
    ]);
    const { user, fields } = openSubmitPage({ api });

    await user.type(fields.title(), 'Dark mode');
    await user.type(fields.description(), 'Please');
    await user.click(fields.submit());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not submit: Invalid request: Too big: expected string to have <=5000 characters',
    );
  });

  it("shows the server's error and keeps what was typed", async () => {
    const api = createFakeApi();
    api.fail('POST', '/api/feedback', 400, 'Title is too long');
    const { user, fields } = openSubmitPage({ api });

    await user.type(fields.title(), 'Dark mode');
    await user.type(fields.description(), 'Please');
    await user.click(fields.submit());

    expect(await screen.findByRole('alert')).toHaveTextContent('Title is too long');
    expect(fields.title()).toHaveValue('Dark mode');
    expect(fields.description()).toHaveValue('Please');
    expect(screen.queryByText(/your feedback was submitted/i)).not.toBeInTheDocument();
  });
});
