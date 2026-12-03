import { z } from 'zod';
import {
  FEEDBACK_DESCRIPTION_MAX,
  FEEDBACK_TITLE_MAX,
  ISSUE_STATUSES,
  NOTE_MAX,
  PRIORITIES,
  PRIORITY_FILTER_VALUES,
  SUBMITTER_NAME_MAX,
  TICKETS_PER_REQUEST_MAX,
} from './constants.js';

// Accepts "?x=A,B", "?x=A&x=B", or both, and turns them into one list.
const toList = (value: unknown): unknown => {
  if (value === undefined) return undefined;
  const parts = Array.isArray(value) ? value : [value];
  return parts
    .flatMap((part) => String(part).split(','))
    .map((part) => part.trim())
    .filter(Boolean);
};

export const submitFeedbackSchema = z.object({
  title: z.string().trim().min(1).max(FEEDBACK_TITLE_MAX),
  description: z.string().trim().min(1).max(FEEDBACK_DESCRIPTION_MAX),
  submitterName: z.string().trim().min(1).max(SUBMITTER_NAME_MAX).optional(),
});
export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;

export const issueIdParamsSchema = z.object({
  issueId: z.coerce.number().int().positive(),
});

export const listIssuesQuerySchema = z
  .object({
    status: z.preprocess(toList, z.array(z.enum(ISSUE_STATUSES)).optional()),
    priority: z.preprocess(toList, z.array(z.enum(PRIORITY_FILTER_VALUES)).optional()),
    // z.iso.date() rejects impossible dates such as 2026-02-31, which Postgres would otherwise 500 on.
    updated_from: z.iso.date().optional(),
    updated_to: z.iso.date().optional(),
    include_archived: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => value === 'true'),
  })
  .refine((query) => !query.updated_from || !query.updated_to || query.updated_from <= query.updated_to, {
    message: 'updated_from must be on or before updated_to',
    path: ['updated_from'],
  });

// PM edits. strictObject rejects unknown fields, so counters, ticket fields and the like can never be
// set through this endpoint. Archive is one-way, hence the literal `true`.
export const patchIssueSchema = z
  .strictObject({
    priority: z.enum(PRIORITIES).nullable().optional(),
    status: z.enum(ISSUE_STATUSES).optional(),
    archived: z.literal(true).optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: 'Provide at least one field to change',
  });

export const addNoteSchema = z.object({
  note: z.string().trim().min(1).max(NOTE_MAX),
});

export const createTicketsSchema = z.object({
  issueIds: z.array(z.number().int().positive()).min(1).max(TICKETS_PER_REQUEST_MAX),
  targetDate: z.iso.date(),
});
