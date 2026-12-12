import { describe, expect, it } from 'vitest';
import { initialView, reduceRun, type RunAction } from './run-state';
import type { Lead } from './types';

const lead = (id: string, fitScore: number, extra: Partial<Lead> = {}): Lead => ({
  id,
  url: `https://${id}`,
  company: id,
  country: 'United States',
  buyerType: 'importer',
  sells: 'Towels',
  fitScore,
  reasons: [],
  evidence: [],
  foundVia: 'q',
  contact: null,
  people: [],
  draft: null,
  ...extra,
});

const run = (actions: RunAction[]) => actions.reduce(reduceRun, initialView);

describe('reduceRun', () => {
  it('upserts leads by id and keeps them sorted by fit score', () => {
    const s = run([
      { type: 'start' },
      { type: 'lead', lead: lead('b.example', 60) },
      { type: 'lead', lead: lead('a.example', 80) },
      { type: 'lead', lead: lead('c.example', 70) },
      { type: 'lead', lead: lead('b.example', 60, { draft: { subject: 's', body: 'b' } }) },
    ]);
    expect(s.leads.map((l) => l.id)).toEqual(['a.example', 'c.example', 'b.example']);
    expect(s.leads[2].draft?.subject).toBe('s');
  });

  it('groups credits by endpoint with call and cached counts', () => {
    const s = run([
      { type: 'start' },
      { type: 'call', step: 'profile', call: { endpoint: 'POST /maps', credits: 1, cached: false } },
      { type: 'call', step: 'profile', call: { endpoint: 'POST /scrapes', credits: 1, cached: false } },
      { type: 'call', step: 'qualify', call: { endpoint: 'POST /scrapes', credits: 0, cached: true } },
      { type: 'call', step: 'qualify', call: { endpoint: 'POST /scrapes', credits: 1, cached: false } },
    ]);
    expect(s.credits.total).toBe(3);
    expect(s.credits.cached).toBe(1);
    expect(s.credits.byEndpoint).toEqual([
      { endpoint: 'POST /maps', calls: 1, cached: 0, credits: 1 },
      { endpoint: 'POST /scrapes', calls: 3, cached: 1, credits: 2 },
    ]);
  });

  it('tracks step status and the latest log line, and marks the running step on error', () => {
    const s = run([
      { type: 'start' },
      { type: 'step', step: 'profile', status: 'start', message: 'Reading' },
      { type: 'log', step: 'profile', message: 'Read 3 pages' },
    ]);
    expect(s.steps.profile).toEqual({ status: 'running', message: 'Read 3 pages' });
    const e = reduceRun(s, { type: 'error', message: 'boom' });
    expect(e.status).toBe('error');
    expect(e.error).toBe('boom');
    expect(e.steps.profile?.status).toBe('error');
  });
});
