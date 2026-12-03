import { describe, expect, it } from 'vitest';
import { SEED_FEEDBACK } from './feedback.js';
import { SEED_USERS } from './users.js';

describe('seed data', () => {
  it('has 30 to 50 requests', () => {
    expect(SEED_FEEDBACK.length).toBeGreaterThanOrEqual(30);
    expect(SEED_FEEDBACK.length).toBeLessThanOrEqual(50);
  });

  it('has no empty titles or descriptions and no duplicate titles', () => {
    const titles = SEED_FEEDBACK.map((f) => f.title.trim().toLowerCase());
    expect(SEED_FEEDBACK.every((f) => f.title.trim() && f.description.trim())).toBe(true);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('only links requests to users that exist', () => {
    const names = new Set(SEED_USERS.map((u) => u.name));
    const unknown = SEED_FEEDBACK.filter((f) => f.userName && !names.has(f.userName));
    expect(unknown).toEqual([]);
  });

  it('has at least one PM (admin) and several regular users', () => {
    expect(SEED_USERS.filter((u) => u.role === 'admin').length).toBeGreaterThanOrEqual(1);
    expect(SEED_USERS.filter((u) => u.role === 'user').length).toBeGreaterThanOrEqual(3);
  });

  it('contains duplicate clusters, and also unrelated one-off requests', () => {
    const sizes = new Map<string, number>();
    for (const f of SEED_FEEDBACK) sizes.set(f.group, (sizes.get(f.group) ?? 0) + 1);

    const clusters = [...sizes.values()].filter((n) => n >= 3);
    const singletons = [...sizes.values()].filter((n) => n === 1);
    expect(clusters.length).toBeGreaterThanOrEqual(5);
    expect(singletons.length).toBeGreaterThanOrEqual(2);
  });

  it('has emerging themes: perf and sso are recent and growing', () => {
    const recent = (group: string) =>
      SEED_FEEDBACK.filter((f) => f.group === group && f.daysAgo <= 14).length;
    const older = (group: string) =>
      SEED_FEEDBACK.filter((f) => f.group === group && f.daysAgo > 14).length;

    // Most of an emerging theme's reports landed in the last two weeks.
    expect(recent('perf')).toBeGreaterThan(older('perf'));
    expect(recent('sso')).toBeGreaterThanOrEqual(older('sso'));
    // An established theme is spread over a longer period, mostly older than two weeks.
    expect(older('dark_mode')).toBeGreaterThan(recent('dark_mode'));
  });

  it('includes anonymous submissions', () => {
    expect(SEED_FEEDBACK.some((f) => !f.userName && f.submitterName === 'Anonymous')).toBe(true);
  });

  it('is dated within the last 90 days, so the demo data stays recent', () => {
    expect(Math.min(...SEED_FEEDBACK.map((f) => f.daysAgo))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...SEED_FEEDBACK.map((f) => f.daysAgo))).toBeLessThanOrEqual(90);
  });
});
