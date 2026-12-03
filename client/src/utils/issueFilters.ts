import { ISSUE_STATUSES, PRIORITY_FILTER_VALUES } from '@feedback/shared';
import type { IssueStatus, PriorityFilter } from '@feedback/shared';

export interface IssueFilters {
  statuses: IssueStatus[];
  priorities: PriorityFilter[];
  // YYYY-MM-DD, or '' for "no bound".
  updatedFrom: string;
  updatedTo: string;
  includeArchived: boolean;
}

export const EMPTY_FILTERS: IssueFilters = {
  statuses: [],
  priorities: [],
  updatedFrom: '',
  updatedTo: '',
  includeArchived: false,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Accepts "?a=1" and "a=1", repeated parameters and comma lists, and keeps only values from `allowed`,
// in the allowed list's order, so one filter state always produces one URL.
const parseList = <T extends string>(params: URLSearchParams, name: string, allowed: readonly T[]): T[] => {
  const given = new Set(params.getAll(name).flatMap((value) => value.split(',')));
  return allowed.filter((value) => given.has(value));
};

// Round-tripping through Date rejects impossible dates like 2026-02-30 that a pattern alone would let in.
const parseDate = (params: URLSearchParams, name: string): string => {
  const value = params.get(name) ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? '' : value;
};

export const parseFilters = (search: string): IssueFilters => {
  const params = new URLSearchParams(search);
  return {
    statuses: parseList(params, 'status', ISSUE_STATUSES),
    priorities: parseList(params, 'priority', PRIORITY_FILTER_VALUES),
    updatedFrom: parseDate(params, 'updated_from'),
    updatedTo: parseDate(params, 'updated_to'),
    includeArchived: params.get('include_archived') === 'true',
  };
};

// The query string (no leading "?") used both in the page URL and in the API request. They use the same
// names on purpose, so the address bar shows exactly what the server was asked. Values are enum names and
// dates, so nothing needs escaping, and commas stay readable.
export const filtersToQuery = (filters: IssueFilters): string => {
  // Filtering the canonical list (rather than sorting the input) also puts the values in a fixed order.
  const statuses = ISSUE_STATUSES.filter((status) => filters.statuses.includes(status));
  const priorities = PRIORITY_FILTER_VALUES.filter((priority) => filters.priorities.includes(priority));
  const parts = [
    statuses.length > 0 && `status=${statuses.join(',')}`,
    priorities.length > 0 && `priority=${priorities.join(',')}`,
    filters.updatedFrom !== '' && `updated_from=${filters.updatedFrom}`,
    filters.updatedTo !== '' && `updated_to=${filters.updatedTo}`,
    filters.includeArchived && 'include_archived=true',
  ];
  return parts.filter(Boolean).join('&');
};

export const hasActiveFilters = (filters: IssueFilters): boolean => filtersToQuery(filters) !== '';

const toUtcDate = (date: Date): string => date.toISOString().slice(0, 10);

// "Last N days": from N days ago to today, both as UTC dates, matching how the server reads them.
export const presetRange = (days: number, now: Date): Pick<IssueFilters, 'updatedFrom' | 'updatedTo'> => ({
  updatedFrom: toUtcDate(new Date(now.getTime() - days * MS_PER_DAY)),
  updatedTo: toUtcDate(now),
});
