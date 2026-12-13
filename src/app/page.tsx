'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import { ExtLink } from '@/components/ext-link';
import { LeadActions } from '@/components/lead-actions';
import { LeadsTable } from '@/components/leads-table';
import { Panel } from '@/components/panel';
import { ProfileCard } from '@/components/profile-card';
import { ProgressPanel } from '@/components/progress-panel';
import { RunForm } from '@/components/run-form';
import { sampleEvents, sampleInput } from '@/lib/fixtures/sample-events';
import { initialView, reduceRun } from '@/lib/run-state';
import type { Run, RunEvent, RunInput } from '@/lib/types';

const DEFAULT_INPUT: RunInput = { url: '', markets: ['United States'] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function duration(run: Run) {
  const s = Math.round((Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000);
  return Number.isFinite(s) && s >= 0 ? (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`) : null;
}

export default function Page() {
  const [view, dispatch] = useReducer(reduceRun, initialView);
  const [fixture, setFixture] = useState(false);
  const [input, setInput] = useState<RunInput>(DEFAULT_INPUT);
  const [lastInput, setLastInput] = useState<RunInput | null>(null);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('fixture') === '1') {
      setFixture(true);
      setInput(sampleInput);
      return;
    }
    const id = params.get('run');
    if (!id) return;
    setLoadingSaved(true);
    fetch(`/api/runs/${encodeURIComponent(id)}`)
      .then(async (res) => {
        let body = await res.json().catch(() => ({}));
        // A hosted server may not keep new runs; this browser kept its own copy when the run finished.
        if (!res.ok) {
          const kept = window.localStorage.getItem(`run:${id}`);
          if (!kept) throw new Error(typeof body.error === 'string' ? body.error : `The server answered ${res.status}.`);
          body = JSON.parse(kept);
        }
        const run = body as Run;
        setInput(run.input);
        dispatch({ type: 'done', run });
      })
      .catch((err) => dispatch({ type: 'error', message: `Could not open saved run ${id}. ${err instanceof Error ? err.message : ''}` }))
      .finally(() => setLoadingSaved(false));
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function run(next: RunInput) {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLastInput(next);
    dispatch({ type: 'start' });

    if (fixture) {
      for (const e of sampleEvents) {
        await sleep(e.type === 'call' ? 35 : e.type === 'log' ? 110 : 240);
        if (ac.signal.aborted) return;
        dispatch(e);
      }
      return;
    }

    let finished = false;
    const handle = (line: string) => {
      if (!line.trim()) return;
      const e = JSON.parse(line) as RunEvent;
      dispatch(e);
      if (e.type === 'done') {
        window.history.replaceState(null, '', `?run=${encodeURIComponent(e.run.id)}`);
        try {
          window.localStorage.setItem(`run:${e.run.id}`, JSON.stringify(e.run));
        } catch {
          // storage full or blocked: the run still shows, it just will not survive a reload
        }
      }
      if (e.type === 'done' || e.type === 'error') finished = true;
    };

    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(typeof body.error === 'string' ? body.error : `The server answered ${res.status}.`);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        lines.forEach(handle);
      }
      handle(buf);
      if (!finished) throw new Error('The run stopped before it finished.');
    } catch (err) {
      if (ac.signal.aborted) return;
      dispatch({ type: 'error', message: err instanceof Error ? err.message : 'Something went wrong.' });
    }
  }

  const running = view.status === 'running';
  const showLeads = view.leads.length > 0 || (running && view.steps.discover);

  return (
    <div className="min-h-screen">
      <header className="border-b border-ink bg-sheet">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
          <h1 className="font-serif text-[26px] font-bold leading-none tracking-tight">Buyer Radar</h1>
          <p className="text-[14px] text-ink-2">Finds the importers in the US, UK and Canada already buying what you make, from public customs records. Every claim links to its source.</p>
          {fixture && (
            <span className="-rotate-2 border-2 border-stamp px-1.5 py-px font-mono text-[12px] font-medium text-stamp">Sample data</span>
          )}
          <p className="text-[12px] text-ink-2 sm:ml-auto">
            Web data by <ExtLink href="https://www.olostep.com">Olostep</ExtLink>
          </p>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1600px] items-start gap-4 p-4 sm:p-6 lg:grid-cols-[19rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="space-y-4">
          <RunForm key={input.url} initial={input} running={running} onRun={run} />
          <ProgressPanel view={view} />
        </div>

        <div className="min-w-0 space-y-4">
          {view.status === 'error' && (
            <div role="alert" className="border border-stamp border-l-4 bg-stamp-tint px-4 py-3">
              <p className="font-medium text-stamp">{lastInput ? 'The run failed' : 'Could not open that run'}</p>
              <p className="mt-0.5 text-[14px] [overflow-wrap:anywhere]">{view.error}</p>
              {!lastInput && <p className="mt-1 text-[13px] text-ink-2">Start a new run with the form.</p>}
              {lastInput && (
                <button
                  type="button"
                  onClick={() => run(lastInput)}
                  className="mt-2 border border-ink bg-white px-3 py-1.5 text-[14px] font-medium hover:bg-ink hover:text-white"
                >
                  Run again
                </button>
              )}
            </div>
          )}

          {view.status === 'idle' && (
            <Panel no={3} title={loadingSaved ? 'Opening saved run…' : 'What happens when you run it'}>
              {!loadingSaved && (
                <ol className="space-y-2 px-4 py-3.5 text-[14px]">
                  {[
                    'Reads your website to learn your products, materials, certifications and capacity.',
                    'Finds mills that make what you make in US customs records, then the US companies importing from them. Other markets you pick are searched on the web.',
                    'Scores each buyer with quotes from its import record and site, finds the purchasing contact, and drafts a first message for you to edit and send. A run takes a few minutes.',
                  ].map((t, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="font-mono text-[13px] text-ink-2">{i + 1}.</span>
                      <span className="max-w-[75ch]">{t}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
          )}

          {view.profile ? (
            <ProfileCard profile={view.profile} />
          ) : (
            running && (
              <Panel no={3} title="Exporter profile">
                <p className="px-4 py-3 text-[14px] text-ink-2">Reading your site…</p>
              </Panel>
            )
          )}

          {showLeads && (
            <Panel
              no={4}
              title="Buyers"
              aside={
                view.run
                  ? [
                      `${view.leads.length} found`,
                      `${view.leads.filter((l) => l.contact?.emails.length || l.people.length).length} with a contact`,
                      duration(view.run),
                      `${view.credits.total} Olostep credits`,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : `${view.leads.length} so far, best fit first`
              }
            >
              {view.leads.length ? (
                <div className="@container">
                  <LeadsTable leads={view.leads} running={running} />
                  <LeadActions leads={view.leads} runId={view.run?.id ?? null} exporterUrl={view.run?.input.url ?? lastInput?.url ?? ''} sample={fixture} />
                </div>
              ) : (
                <p className="px-4 py-3 text-[14px] text-ink-2">Looking for buyers…</p>
              )}
            </Panel>
          )}
        </div>
      </main>
    </div>
  );
}
