'use client';

import { useState } from 'react';
import { leadsToCsv } from '@/lib/csv';
import type { Lead } from '@/lib/types';
import { shortUrl } from './ext-link';

type WatchState = { kind: 'idle' } | { kind: 'busy' } | { kind: 'ok'; id: string; status: string } | { kind: 'error'; message: string };

export function LeadActions({ leads, runId, exporterUrl, sample }: { leads: Lead[]; runId: string | null; exporterUrl: string; sample: boolean }) {
  const [email, setEmail] = useState('');
  const [watch, setWatch] = useState<WatchState>({ kind: 'idle' });

  function downloadCsv() {
    // Byte-order mark so Excel opens the file as UTF-8.
    const blob = new Blob([String.fromCharCode(0xfeff) + leadsToCsv(leads)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `buyer-radar-${shortUrl(exporterUrl).replace(/[^a-z0-9.-]+/gi, '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function startWatch(e: React.FormEvent) {
    e.preventDefault();
    if (!runId) return;
    if (sample) return setWatch({ kind: 'error', message: 'This is sample data, so no monitor was created.' });
    setWatch({ kind: 'busy' });
    try {
      const res = await fetch('/api/watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId, email }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body.error === 'string' ? body.error : `Request failed (${res.status})`);
      setWatch({ kind: 'ok', id: String(body.id), status: String(body.status) });
    } catch (err) {
      setWatch({ kind: 'error', message: err instanceof Error ? err.message : 'Request failed' });
    }
  }

  return (
    <div className="grid gap-4 border-t border-ink bg-paper/40 px-4 py-3.5 @3xl:grid-cols-[auto_1fr] @3xl:items-start @3xl:gap-8">
      <div>
        <button
          type="button"
          onClick={downloadCsv}
          className="border border-ink bg-ink px-3.5 py-2 text-[14px] font-medium text-white hover:bg-navy"
        >
          Download CSV
        </button>
        <p className="mt-1 text-[12px] text-ink-2">{leads.length} buyers, with evidence, contacts and drafts</p>
      </div>

      <form onSubmit={startWatch} className="min-w-0">
        <label htmlFor="watch-email" className="block text-[13px] font-medium">
          Watch weekly
          <span className="font-normal text-ink-2">, and get an email when new buyers appear for this search</span>
        </label>
        <div className="mt-1 flex flex-wrap gap-2">
          <input
            id="watch-email"
            type="email"
            required
            autoComplete="email"
            placeholder="you@yourcompany.pk"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-w-0 flex-1 basis-56 border border-rule-2 bg-white px-2.5 py-1.5 text-[14px] focus-visible:border-navy"
          />
          <button
            type="submit"
            disabled={!runId || watch.kind === 'busy'}
            className="border border-ink bg-white px-3.5 py-1.5 text-[14px] font-medium hover:bg-ink hover:text-white disabled:cursor-not-allowed disabled:border-rule-2 disabled:text-ink-2 disabled:hover:bg-white"
          >
            {watch.kind === 'busy' ? 'Creating…' : 'Watch weekly'}
          </button>
        </div>
        <div aria-live="polite" className="mt-1 text-[13px]">
          {!runId && <p className="text-ink-2">Available when the run finishes.</p>}
          {watch.kind === 'ok' && (
            <p className="text-go">
              Monitor <span className="font-mono">{watch.id}</span> created. Status: {watch.status}.
            </p>
          )}
          {watch.kind === 'error' && <p className="text-stamp">{watch.message}</p>}
        </div>
      </form>
    </div>
  );
}
