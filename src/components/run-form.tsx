'use client';

import { useState } from 'react';
import type { RunInput } from '@/lib/types';
import { Panel } from './panel';

const US = 'United States';
const MARKETS = ['United States', 'United Kingdom', 'Canada', 'Germany', 'United Arab Emirates', 'Saudi Arabia', 'Australia'];
/** Markets whose buyers come with official import records. The rest publish none. */
const PROVEN = new Set(['United States', 'United Kingdom', 'Canada']);

export function RunForm({
  initial,
  running,
  onRun,
}: {
  initial: RunInput;
  running: boolean;
  onRun: (input: RunInput) => void;
}) {
  const [url, setUrl] = useState(initial.url);
  const [markets, setMarkets] = useState(() => [US, ...initial.markets.filter((m) => m !== US)]);

  // US customs records are the main source, so the United States is always searched.
  const toggle = (m: string) =>
    m !== US && setMarkets((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  // Owners often paste "mysite.pk"; type=url needs a scheme.
  const withScheme = (v: string) => (v.trim() && !/^[a-z][a-z0-9+.-]*:\/\//i.test(v.trim()) ? `https://${v.trim()}` : v.trim());

  return (
    <Panel no={1} title="Exporter and markets">
      <form
        className="space-y-4 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          onRun({ url: withScheme(url), markets: MARKETS.filter((m) => markets.includes(m)) });
        }}
      >
        <div>
          <label htmlFor="site" className="mb-1 block text-[13px] font-medium">
            Your company website
          </label>
          <input
            id="site"
            type="url"
            required
            inputMode="url"
            autoComplete="url"
            placeholder="https://yourcompany.pk"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={() => setUrl(withScheme(url))}
            className="w-full border border-rule-2 bg-white px-2.5 py-2 font-mono text-[14px] placeholder:text-ink-2/70 focus-visible:border-navy"
          />
        </div>

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">
            Target markets <span className="font-normal text-ink-2">(up to 3)</span>
          </legend>
          <p id="markets-hint" className="mb-2 text-[12px] leading-snug text-ink-2">
            United States buyers come from US customs records and are always included. United Kingdom and Canada
            buyers come from their governments' importer records. The other markets publish no importer names, so
            they are found by web search and have fewer details.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {MARKETS.map((m) => {
              const on = markets.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={on}
                  aria-describedby={m === US ? 'markets-hint' : undefined}
                  aria-disabled={m === US || undefined}
                  disabled={!on && markets.length >= 3}
                  onClick={() => toggle(m)}
                  className={`border px-2 py-1 text-[13px] leading-tight ${
                    on ? 'border-navy bg-navy text-white' : 'border-rule-2 bg-white text-ink hover:border-ink'
                  } ${m === US ? 'cursor-default' : 'disabled:cursor-not-allowed disabled:border-rule disabled:text-ink-2/60 disabled:hover:border-rule'}`}
                >
                  {m}
                  {!PROVEN.has(m) && <span className={on ? 'text-white/70' : 'text-ink-2'}> · web search</span>}
                </button>
              );
            })}
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={running}
          className="w-full border border-ink bg-ink px-4 py-2.5 text-[15px] font-medium text-white hover:bg-navy disabled:cursor-not-allowed disabled:border-rule-2 disabled:bg-rule disabled:text-ink-2"
        >
          {running ? 'Running…' : 'Find buyers'}
        </button>
        <p className="mt-3 text-[13px] text-ink-2">
          A live run takes about two minutes. Or open a finished one:{' '}
          <a className="underline decoration-rule-2 underline-offset-2 hover:text-ink" href="/?run=sampletowel">towel mill, Pakistan</a>
          {' · '}
          <a className="underline decoration-rule-2 underline-offset-2 hover:text-ink" href="/?run=sampletea">tea company, Sri Lanka</a>
        </p>
      </form>
    </Panel>
  );
}
