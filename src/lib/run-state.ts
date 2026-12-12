// Pure view state for one run, built from the streamed RunEvents.
import type { ExporterProfile, Lead, OlostepCall, Run, RunEvent, StepId } from './types';

export type StepStatus = 'waiting' | 'running' | 'done' | 'error';

export interface EndpointCredits {
  endpoint: string;
  calls: number;
  cached: number;
  credits: number;
}

export interface RunView {
  status: 'idle' | 'running' | 'done' | 'error';
  steps: Partial<Record<StepId, { status: StepStatus; message: string }>>;
  logs: { step: StepId; message: string }[];
  profile: ExporterProfile | null;
  /** Sorted by fitScore, highest first. */
  leads: Lead[];
  credits: { total: number; calls: number; cached: number; byEndpoint: EndpointCredits[] };
  run: Run | null;
  error: string | null;
}

export type RunAction = RunEvent | { type: 'start' };

export const initialView: RunView = {
  status: 'idle',
  steps: {},
  logs: [],
  profile: null,
  leads: [],
  credits: { total: 0, calls: 0, cached: 0, byEndpoint: [] },
  run: null,
  error: null,
};

const byFit = (a: Lead, b: Lead) => b.fitScore - a.fitScore || a.id.localeCompare(b.id);

function addCall(credits: RunView['credits'], call: OlostepCall): RunView['credits'] {
  const found = credits.byEndpoint.some((e) => e.endpoint === call.endpoint);
  const add = (e: EndpointCredits) => ({
    ...e,
    calls: e.calls + 1,
    cached: e.cached + (call.cached ? 1 : 0),
    credits: e.credits + call.credits,
  });
  return {
    total: credits.total + call.credits,
    calls: credits.calls + 1,
    cached: credits.cached + (call.cached ? 1 : 0),
    byEndpoint: found
      ? credits.byEndpoint.map((e) => (e.endpoint === call.endpoint ? add(e) : e))
      : [...credits.byEndpoint, add({ endpoint: call.endpoint, calls: 0, cached: 0, credits: 0 })],
  };
}

export function reduceRun(state: RunView, action: RunAction): RunView {
  switch (action.type) {
    case 'start':
      return { ...initialView, status: 'running' };
    case 'step': {
      const status = action.status === 'start' ? 'running' : action.status;
      return { ...state, steps: { ...state.steps, [action.step]: { status, message: action.message } } };
    }
    case 'log': {
      const prev = state.steps[action.step];
      return {
        ...state,
        logs: [...state.logs, { step: action.step, message: action.message }],
        steps: { ...state.steps, [action.step]: { status: prev?.status ?? 'running', message: action.message } },
      };
    }
    case 'call':
      return { ...state, credits: addCall(state.credits, action.call) };
    case 'profile':
      return { ...state, profile: action.profile };
    case 'lead': {
      const leads = state.leads.filter((l) => l.id !== action.lead.id);
      return { ...state, leads: [...leads, action.lead].sort(byFit) };
    }
    case 'done': {
      const { run } = action;
      const steps: RunView['steps'] = { ...state.steps };
      for (const id of Object.keys(steps) as StepId[]) {
        if (steps[id]?.status === 'running') steps[id] = { ...steps[id], status: 'done' };
      }
      // A saved run opened by id arrives with no step events: show every step as done.
      if (Object.keys(steps).length === 0) {
        for (const id of ['profile', 'discover', 'qualify', 'contacts', 'draft'] as StepId[]) {
          steps[id] = { status: 'done', message: '' };
        }
      }
      return {
        ...state,
        status: 'done',
        steps,
        run,
        profile: run.profile,
        leads: [...run.leads].sort(byFit),
        credits: run.calls.reduce(addCall, initialView.credits),
        error: null,
      };
    }
    case 'error': {
      const steps: RunView['steps'] = { ...state.steps };
      for (const id of Object.keys(steps) as StepId[]) {
        if (steps[id]?.status === 'running') steps[id] = { ...steps[id], status: 'error' };
      }
      return { ...state, status: 'error', steps, error: action.message };
    }
  }
}
