import { beforeEach, describe, expect, it } from 'vitest';
import { API_ROUTES, HTTP_STATUS, NOTE_MAX } from '../constants.js';
import { useTestApi } from '../test/api.js';
import { insertIssue, insertNote, insertPmAndUser, LONG_AGO, readUpdatedAt } from '../test/fixtures.js';

describe('issue detail and notes', () => {
  const api = useTestApi();
  let pmId: number;
  let userId: number;
  let issueId: number;

  beforeEach(async () => {
    ({ pmId, userId } = await insertPmAndUser(api.pool));
    issueId = await insertIssue(api.pool, { title: 'Detail me', updatedAt: LONG_AGO });
  });

  const detail = (id: number | string = issueId, as?: number) =>
    api.request(`${API_ROUTES.ISSUES}/${id}`, { userId: as });
  // `as` is the caller: a user id, or null for "not logged in". (Not undefined: that would trigger the default.)
  const addNote = (body: unknown, as: number | null = pmId, id: number | string = issueId) =>
    api.request(`${API_ROUTES.ISSUES}/${id}/notes`, { method: 'POST', body, userId: as ?? undefined });

  describe('GET /api/issues/:id', () => {
    it('returns the issue with its notes, oldest first, with the author name', async () => {
      await insertNote(api.pool, { issueId, userId: pmId, note: 'second', createdAt: '2026-02-01T00:00:00Z' });
      await insertNote(api.pool, { issueId, userId: pmId, note: 'first', createdAt: '2026-01-01T00:00:00Z' });

      const { status, body } = await detail();

      expect(status).toBe(HTTP_STATUS.OK);
      expect(body.issue).toMatchObject({ id: issueId, title: 'Detail me' });
      expect(body.notes.map((n: { note: string }) => n.note)).toEqual(['first', 'second']);
      expect(body.notes[0]).toMatchObject({ authorName: 'Pat PM', userId: pmId });
    });

    it('hides deleted notes and notes from other issues', async () => {
      await insertNote(api.pool, { issueId, userId: pmId, note: 'kept' });
      await insertNote(api.pool, { issueId, userId: pmId, note: 'deleted', deleted: true });
      await insertNote(api.pool, { issueId: await insertIssue(api.pool), userId: pmId, note: 'elsewhere' });

      const { body } = await detail();

      expect(body.notes.map((n: { note: string }) => n.note)).toEqual(['kept']);
    });

    it('is open to everyone, including anonymous visitors', async () => {
      expect((await detail(issueId, undefined)).status).toBe(HTTP_STATUS.OK);
      expect((await detail(issueId, userId)).status).toBe(HTTP_STATUS.OK);
    });

    it('returns 404 for a missing issue and 400 for a non-numeric id', async () => {
      expect((await detail(424242)).status).toBe(HTTP_STATUS.NOT_FOUND);
      expect((await detail('abc')).status).toBe(HTTP_STATUS.BAD_REQUEST);
    });
  });

  describe('POST /api/issues/:id/notes (PM only)', () => {
    it('returns 401 with no user, 403 for a regular user, 201 for a PM', async () => {
      const anonymous = await addNote({ note: 'hi' }, null);
      const regular = await addNote({ note: 'hi' }, userId);
      const pm = await addNote({ note: 'hi' }, pmId);

      expect(anonymous.status).toBe(HTTP_STATUS.UNAUTHORIZED);
      expect(regular.status).toBe(HTTP_STATUS.FORBIDDEN);
      expect(pm.status).toBe(HTTP_STATUS.CREATED);
    });

    it('saves the note under the PM who wrote it, trimmed, and shows it in the detail', async () => {
      const { body } = await addNote({ note: '  Customer asked twice  ' });

      expect(body.note).toMatchObject({ note: 'Customer asked twice', userId: pmId, authorName: 'Pat PM' });
      expect((await detail()).body.notes).toHaveLength(1);
    });

    it('bumps the issue updated_at', async () => {
      await addNote({ note: 'hi' });

      expect(await readUpdatedAt(api.pool, issueId)).not.toBe(LONG_AGO);
    });

    it.each([
      ['a missing note', {}],
      ['an empty note', { note: '' }],
      ['a whitespace-only note', { note: '   ' }],
      ['a note that is too long', { note: 'x'.repeat(NOTE_MAX + 1) }],
      ['a non-string note', { note: 42 }],
    ])('returns 400 for %s and saves nothing', async (_label, body) => {
      const { status } = await addNote(body);

      expect(status).toBe(HTTP_STATUS.BAD_REQUEST);
      expect((await detail()).body.notes).toEqual([]);
      expect(await readUpdatedAt(api.pool, issueId)).toBe(LONG_AGO);
    });

    it('returns 404 for a missing issue', async () => {
      expect((await addNote({ note: 'hi' }, pmId, 424242)).status).toBe(HTTP_STATUS.NOT_FOUND);
    });
  });
});
