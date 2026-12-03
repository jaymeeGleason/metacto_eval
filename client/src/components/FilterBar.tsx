import { ISSUE_STATUSES, PRIORITY_FILTER_VALUES } from '@feedback/shared';
import type { IssueStatus } from '@feedback/shared';
import { DATE_PRESET_DAYS, PRIORITY_LABELS, STATUS_LABELS } from '../constants';
import { EMPTY_FILTERS, hasActiveFilters, presetRange } from '../utils/issueFilters';
import type { IssueFilters } from '../utils/issueFilters';

interface FilterBarProps {
  filters: IssueFilters;
  // Matches per status from the server; absent until the first load.
  statusCounts?: Record<IssueStatus, number>;
  onChange: (filters: IssueFilters) => void;
}

const toggleValue = <T,>(values: T[], value: T): T[] =>
  values.includes(value) ? values.filter((existing) => existing !== value) : [...values, value];

export const FilterBar = ({ filters, statusCounts, onChange }: FilterBarProps) => (
  <section className="filters" aria-label="Filters">
    <fieldset>
      <legend>Status</legend>
      {ISSUE_STATUSES.map((status) => (
        <label key={status}>
          <input
            type="checkbox"
            checked={filters.statuses.includes(status)}
            onChange={() => onChange({ ...filters, statuses: toggleValue(filters.statuses, status) })}
          />
          {statusCounts ? `${STATUS_LABELS[status]} (${statusCounts[status]})` : STATUS_LABELS[status]}
        </label>
      ))}
    </fieldset>

    <fieldset>
      <legend>Priority</legend>
      {PRIORITY_FILTER_VALUES.map((priority) => (
        <label key={priority}>
          <input
            type="checkbox"
            checked={filters.priorities.includes(priority)}
            onChange={() => onChange({ ...filters, priorities: toggleValue(filters.priorities, priority) })}
          />
          {PRIORITY_LABELS[priority]}
        </label>
      ))}
    </fieldset>

    <fieldset>
      <legend>Last updated</legend>
      <label>
        Updated from
        <input
          type="date"
          value={filters.updatedFrom}
          onChange={(event) => onChange({ ...filters, updatedFrom: event.target.value })}
        />
      </label>
      <label>
        Updated to
        <input
          type="date"
          value={filters.updatedTo}
          onChange={(event) => onChange({ ...filters, updatedTo: event.target.value })}
        />
      </label>
      {DATE_PRESET_DAYS.map((days) => (
        <button key={days} type="button" onClick={() => onChange({ ...filters, ...presetRange(days, new Date()) })}>
          {`Last ${days} days`}
        </button>
      ))}
    </fieldset>

    <label>
      <input
        type="checkbox"
        checked={filters.includeArchived}
        onChange={() => onChange({ ...filters, includeArchived: !filters.includeArchived })}
      />
      Show archived
    </label>

    <button type="button" disabled={!hasActiveFilters(filters)} onClick={() => onChange(EMPTY_FILTERS)}>
      Clear filters
    </button>
  </section>
);
