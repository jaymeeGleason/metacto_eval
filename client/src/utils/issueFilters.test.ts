import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, filtersToQuery, hasActiveFilters, parseFilters, presetRange } from './issueFilters';

describe('filtersToQuery', () => {
  it('is empty when no filter is set', () => {
    expect(filtersToQuery(EMPTY_FILTERS)).toBe('');
  });

  it('writes the names the API expects, with comma-separated lists', () => {
    const query = filtersToQuery({
      statuses: ['NEW', 'PLANNED'],
      priorities: ['HIGH', 'UNSET'],
      updatedFrom: '2026-11-01',
      updatedTo: '2026-11-30',
      includeArchived: true,
    });

    expect(query).toBe(
      'status=NEW,PLANNED&priority=HIGH,UNSET&updated_from=2026-11-01&updated_to=2026-11-30&include_archived=true',
    );
  });

  it('leaves out anything that is not set', () => {
    expect(filtersToQuery({ ...EMPTY_FILTERS, priorities: ['UNSET'] })).toBe('priority=UNSET');
    expect(filtersToQuery({ ...EMPTY_FILTERS, updatedFrom: '2026-11-01' })).toBe('updated_from=2026-11-01');
  });

  it('orders values the same way every time, so one filter state is one URL', () => {
    const query = filtersToQuery({ ...EMPTY_FILTERS, statuses: ['PLANNED', 'NEW'], priorities: ['UNSET', 'LOW'] });

    expect(query).toBe('status=NEW,PLANNED&priority=LOW,UNSET');
  });
});

describe('parseFilters', () => {
  it('gives empty filters for an empty query string', () => {
    expect(parseFilters('')).toEqual(EMPTY_FILTERS);
    expect(parseFilters('?')).toEqual(EMPTY_FILTERS);
  });

  it('reads what filtersToQuery writes (with or without the leading ?)', () => {
    const filters = {
      statuses: ['NEW', 'UNDER_REVIEW'],
      priorities: ['MED', 'UNSET'],
      updatedFrom: '2026-11-01',
      updatedTo: '2026-11-30',
      includeArchived: true,
    } as const;
    const query = filtersToQuery({ ...filters, statuses: [...filters.statuses], priorities: [...filters.priorities] });

    expect(parseFilters(query)).toEqual(filters);
    expect(parseFilters(`?${query}`)).toEqual(filters);
  });

  it('accepts repeated parameters as well as comma lists', () => {
    expect(parseFilters('?status=NEW&status=PLANNED').statuses).toEqual(['NEW', 'PLANNED']);
  });

  it('ignores values that are not valid, instead of failing', () => {
    const parsed = parseFilters(
      '?status=NEW,BOGUS&priority=HIGH,URGENT&updated_from=yesterday&updated_to=2026-13-45&include_archived=maybe',
    );

    expect(parsed).toEqual({
      statuses: ['NEW'],
      priorities: ['HIGH'],
      updatedFrom: '',
      updatedTo: '',
      includeArchived: false,
    });
  });

  it('ignores parameters it does not know', () => {
    expect(parseFilters('?page=3&status=SHIPPED').statuses).toEqual(['SHIPPED']);
  });
});

describe('hasActiveFilters', () => {
  it('is false for empty filters and true when any filter is set', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, statuses: ['NEW'] })).toBe(true);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, priorities: ['UNSET'] })).toBe(true);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, updatedTo: '2026-11-30' })).toBe(true);
    expect(hasActiveFilters({ ...EMPTY_FILTERS, includeArchived: true })).toBe(true);
  });
});

describe('presetRange', () => {
  const now = new Date('2026-12-02T15:00:00.000Z');

  it('runs from N days ago to today, as UTC dates', () => {
    expect(presetRange(7, now)).toEqual({ updatedFrom: '2026-11-25', updatedTo: '2026-12-02' });
    expect(presetRange(30, now)).toEqual({ updatedFrom: '2026-11-02', updatedTo: '2026-12-02' });
    expect(presetRange(90, now)).toEqual({ updatedFrom: '2026-09-03', updatedTo: '2026-12-02' });
  });

  it('uses the UTC day, not the local one, near midnight', () => {
    expect(presetRange(7, new Date('2026-12-02T23:59:59.000Z')).updatedTo).toBe('2026-12-02');
    expect(presetRange(7, new Date('2026-12-03T00:00:01.000Z')).updatedTo).toBe('2026-12-03');
  });
});
