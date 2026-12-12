import type { RunView, StepStatus } from '@/lib/run-state';
import { STEPS } from '@/lib/types';
import { Panel } from './panel';

const STATUS_TEXT: Record<StepStatus, string> = { waiting: 'Waiting', running: 'Running', done: 'Done', error: 'Failed' };

function Box({ status }: { status: StepStatus }) {
  const cls = {
    waiting: 'border-rule-2 bg-white',
    running: 'border-navy hatch',
    done: 'border-go bg-go text-white',
    error: 'border-stamp bg-stamp text-white',
  }[status];
  return (
    <span aria-hidden className={`mt-0.5 grid size-4 shrink-0 place-items-center border ${cls}`}>
      {status === 'done' && (
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M2.5 6.5l2.5 2.5 4.5-6" />
        </svg>
      )}
      {status === 'error' && (
        <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M2 2l8 8M10 2l-8 8" />
        </svg>
      )}
    </span>
  );
}

export function ProgressPanel({ view }: { view: RunView }) {
  const { credits } = view;
  const done = STEPS.filter((s) => view.steps[s.id]?.status === 'done').length;
  const running = STEPS.find((s) => view.steps[s.id]?.status === 'running');

  return (
    <Panel no={2} title="Progress" aside={view.status === 'idle' ? null : `${done} of ${STEPS.length} done`}>
      <p className="sr-only" aria-live="polite">
        {view.status === 'running' && running ? `${running.label}. ${view.steps[running.id]?.message ?? ''}` : ''}
        {view.status === 'done' ? `Run finished. ${view.leads.length} buyers found.` : ''}
        {view.status === 'error' ? `Run failed: ${view.error}` : ''}
      </p>
      <ol className="divide-y divide-rule/70 px-4 py-1">
        {STEPS.map((s, i) => {
          const st = view.steps[s.id]?.status ?? 'waiting';
          const msg = view.steps[s.id]?.message;
          return (
            <li key={s.id} className="flex gap-2.5 py-2">
              <Box status={st} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`text-[14px] ${st === 'waiting' ? 'text-ink-2' : 'font-medium'}`}>
                    <span className="mr-1.5 font-mono text-[12px] text-ink-2">{i + 1}.</span>
                    {s.label}
                  </span>
                  <span className={`shrink-0 text-[12px] ${st === 'error' ? 'text-stamp' : 'text-ink-2'}`}>{STATUS_TEXT[st]}</span>
                </div>
                {msg && st !== 'waiting' && (
                  <p className={`truncate font-mono text-[12px] ${st === 'error' ? 'text-stamp' : 'text-ink-2'}`} title={msg}>
                    {msg}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="border-t border-rule px-4 pb-3 pt-2.5">
        <h3 className="mb-1 flex items-baseline justify-between text-[13px] font-medium">
          Olostep credits
          <span className="font-mono text-[12px] font-normal text-ink-2">
            {credits.calls} calls{credits.cached ? `, ${credits.cached} cached` : ''}
          </span>
        </h3>
        {credits.byEndpoint.length === 0 ? (
          <p className="text-[13px] text-ink-2">No calls yet.</p>
        ) : (
          <table className="w-full font-mono text-[12px] tabular-nums">
            <thead>
              <tr className="text-left text-ink-2">
                <th scope="col" className="py-1 font-normal">Endpoint</th>
                <th scope="col" className="py-1 pl-2 text-right font-normal">Calls</th>
                <th scope="col" className="py-1 pl-3 text-right font-normal">Credits</th>
              </tr>
            </thead>
            <tbody>
              {credits.byEndpoint.map((e) => (
                <tr key={e.endpoint} className="border-t border-dotted border-rule-2 align-top">
                  <td className="break-words py-1 pr-2" title={e.endpoint}>
                    {e.endpoint.replace('@olostep/', '')}
                  </td>
                  <td className="whitespace-nowrap py-1 text-right">
                    {e.calls}
                    {e.cached > 0 && <span className="block text-[11px] text-go">{e.cached} cached</span>}
                  </td>
                  <td className="py-1 pl-3 text-right">{e.credits}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-ink">
                <th scope="row" colSpan={2} className="py-1 text-left font-medium">
                  Total
                </th>
                <td className="border-b-[3px] border-double border-ink py-1 pl-2 text-right text-[14px] font-medium">{credits.total}</td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </Panel>
  );
}
