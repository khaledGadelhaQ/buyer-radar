'use client';

import { useState } from 'react';
import { CUSTOMS_SITE, formatDate } from '@/lib/pipeline/customs';
import type { CustomsRecord, Lead, RegisterRecord, SupplierLink } from '@/lib/types';
import { ExtLink, shortUrl } from './ext-link';

const TYPE_LABEL: Record<Lead['buyerType'], string> = {
  importer: 'Importer',
  wholesaler: 'Wholesaler',
  distributor: 'Distributor',
  retailer: 'Retailer',
  brand: 'Brand',
  other: 'Other',
};

function Waiting({ children }: { children: React.ReactNode }) {
  return <p className="border border-dashed border-rule-2 px-2.5 py-1.5 text-[13px] text-ink-2">{children}</p>;
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <h4 className="mb-1 text-[13px] font-semibold">{title}</h4>
      {children}
    </div>
  );
}

function CopyDraft({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  return (
    <button
      type="button"
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => setState('copied'),
          () => setState('failed'),
        ).finally(() => setTimeout(() => setState('idle'), 2000))
      }
      className="border border-ink bg-white px-2.5 py-1 text-[13px] font-medium hover:bg-ink hover:text-white"
    >
      <span aria-live="polite">{state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy draft'}</span>
    </button>
  );
}

const EMAIL = /^[^\s@?&#/]+@[^\s@?&#/]+\.[^\s@?&#/]+$/;

function SupplierTable({ caption, rows }: { caption: string; rows: SupplierLink[] }) {
  if (!rows.length) return null;
  return (
    <table className="mt-2 w-full text-[13px] tabular-nums">
      <caption className="mb-0.5 text-left text-[12px] font-medium text-ink-2">{caption}</caption>
      <thead>
        <tr className="border-b border-rule-2 text-left text-[12px] text-ink-2">
          <th scope="col" className="py-0.5 font-normal">Supplier</th>
          <th scope="col" className="py-0.5 font-normal">Country</th>
          <th scope="col" className="py-0.5 text-right font-normal">Shipments</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.url + r.name} className="border-b border-dotted border-rule-2 align-top">
            <td className="py-0.5 pr-2">
              <ExtLink href={r.url}>{r.name}</ExtLink>
            </td>
            <td className="py-0.5 pr-2 text-ink-2">{r.country ?? '-'}</td>
            <td className="py-0.5 text-right font-mono">{r.shipments.toLocaleString('en-US')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CustomsBlock({ c }: { c: CustomsRecord }) {
  return (
    <div className="border border-rule-2 bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="text-[13px] font-semibold">US customs record</h4>
        <span className="font-mono text-[12px]">
          <ExtLink href={c.url} />
        </span>
      </div>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13px]">
        {c.address && (
          <>
            <dt className="text-ink-2">Address</dt>
            <dd>{c.address}</dd>
          </>
        )}
        <dt className="text-ink-2">Shipments</dt>
        <dd className="font-mono">{c.totalShipments?.toLocaleString('en-US') ?? 'Not shown'}</dd>
        <dt className="text-ink-2">Last shipment</dt>
        <dd className="font-mono">{formatDate(c.lastShipment) ?? 'Not shown'}</dd>
      </dl>
      {c.importsFromHome && (
        <p className="mt-2 inline-block border border-go bg-go-tint px-1.5 py-px text-[12px] font-medium text-go">Already buys from your country</p>
      )}
      <div className="grid items-start gap-x-6 @3xl:grid-cols-2">
        <SupplierTable caption="Buys from your competitors" rows={c.matchedSuppliers} />
        <SupplierTable caption="Its largest suppliers overall" rows={c.topSuppliers} />
      </div>
    </div>
  );
}

/** UK and Canada: the government importer register entry that proves the company imports the product. */
function RegisterBlock({ r }: { r: RegisterRecord }) {
  return (
    <div className="border border-rule-2 bg-white px-3 py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="text-[13px] font-semibold">{r.source}</h4>
        <span className="max-w-full truncate font-mono text-[12px]">
          <ExtLink href={r.url}>Open the record</ExtLink>
        </span>
      </div>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13px]">
        {r.address && (
          <>
            <dt className="text-ink-2">Address</dt>
            <dd>{r.address}</dd>
          </>
        )}
        <dt className="text-ink-2">Product</dt>
        <dd>
          <span className="font-mono">HS {r.code}</span> · {r.product}
        </dd>
        {r.monthsActive != null && (
          <>
            <dt className="text-ink-2">Imported in</dt>
            <dd>
              <span className="font-mono">{r.monthsActive}</span> of the last <span className="font-mono">{r.period}</span> months on record
              {r.lastMonth ? `, latest ${r.lastMonth}` : ''}
            </dd>
          </>
        )}
        {r.allLines ? (
          <>
            <dt className="text-ink-2">Product lines</dt>
            <dd>
              <span className="font-mono">{r.sameLines}</span> of <span className="font-mono">{r.allLines.toLocaleString('en-US')}</span> in this product
              group
            </dd>
          </>
        ) : null}
        {r.year != null && (
          <>
            <dt className="text-ink-2">Listed</dt>
            <dd>
              Major importer in <span className="font-mono">{r.year}</span>
            </dd>
          </>
        )}
      </dl>
      <p className="mt-2 text-[12px] leading-snug text-ink-2">
        This register names the importer and the product. It does not name the supplier or the volume.
      </p>
    </div>
  );
}

/** True when no website of the company's own was found: the link is still its customs or register record. */
const hasNoSite = (l: Lead) => l.url.startsWith(CUSTOMS_SITE) || l.url === l.register?.url;

const SOURCE_LABEL = { customs: 'US customs record', register: 'Import register', website: 'Their website' } as const;

const matchedShipments = (l: Lead) => l.customs?.matchedSuppliers.reduce((n, s) => n + s.shipments, 0) ?? 0;

function Detail({ lead, running, id }: { lead: Lead; running: boolean; id: string }) {
  const c = lead.contact;
  const noSite = hasNoSite(lead);
  const to = c?.emails.find((m) => EMAIL.test(m));
  return (
    <div id={id} className="grid gap-x-8 gap-y-4 border-t border-dashed border-rule-2 bg-paper/40 px-4 py-4 @3xl:grid-cols-2 @3xl:pl-12">
      {lead.customs && (
        <div className="@3xl:col-span-2">
          <CustomsBlock c={lead.customs} />
        </div>
      )}
      {lead.register && (
        <div className="@3xl:col-span-2">
          <RegisterBlock r={lead.register} />
        </div>
      )}

      <Part title="Why it fits">
        <ul className="list-disc space-y-0.5 pl-4 text-[14px] marker:text-ink-2">
          {lead.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
        {!lead.customs && !lead.register && (
          <p className="mt-1.5 text-[12px] text-ink-2">
            Found via <span className="font-mono">{lead.foundVia}</span>
          </p>
        )}
      </Part>

      <Part title="Evidence">
        {lead.evidence.length === 0 ? (
          <Waiting>No quote kept.</Waiting>
        ) : (
          <ul className="space-y-2">
            {lead.evidence.map((e, i) => (
              <li key={i}>
                {e.source && (
                  <p className="mb-0.5 text-[12px] text-ink-2">{SOURCE_LABEL[e.source]}</p>
                )}
                <blockquote
                  className={`border-l-2 border-navy pl-2.5 leading-snug [overflow-wrap:anywhere] ${e.source === 'website' ? 'font-serif text-[15px]' : 'font-mono text-[12px]'}`}
                >
                  {e.quote}
                </blockquote>
                <p className="mt-0.5 pl-3 font-mono text-[12px]">
                  <ExtLink href={e.url} />
                </p>
              </li>
            ))}
          </ul>
        )}
      </Part>

      <Part title="Contact">
        {!c ? (
          <Waiting>{running ? 'Website not read yet.' : noSite ? 'We could not find this company\u2019s own website.' : 'No contact details found on their site.'}</Waiting>
        ) : (
          <dl className="space-y-1 text-[14px]">
            {c.emails.length > 0 && (
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-[13px] text-ink-2">Email</dt>
                <dd className="min-w-0 space-y-0.5">
                  {c.emails.map((m) => (
                    <div key={m} className="break-all">
                      {EMAIL.test(m) ? <a className="link" href={`mailto:${m}`}>{m}</a> : m}
                    </div>
                  ))}
                </dd>
              </div>
            )}
            {c.phones.length > 0 && (
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-[13px] text-ink-2">Phone</dt>
                <dd className="font-mono text-[13px]">{c.phones.join(', ')}</dd>
              </div>
            )}
            {c.socials.length > 0 && (
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-[13px] text-ink-2">Social</dt>
                <dd className="min-w-0 space-y-0.5 text-[13px]">
                  {c.socials.map((s) => (
                    <div key={s}>
                      <ExtLink href={s} />
                    </div>
                  ))}
                </dd>
              </div>
            )}
            {c.contactPage && (
              <div className="flex gap-2">
                <dt className="w-16 shrink-0 text-[13px] text-ink-2">Page</dt>
                <dd className="min-w-0 text-[13px]">
                  <ExtLink href={c.contactPage} />
                </dd>
              </div>
            )}
            {!c.emails.length && !c.phones.length && !c.socials.length && !c.contactPage && (
              <Waiting>{noSite ? 'We could not find this company\u2019s own website.' : 'No email address is published on their site.'}</Waiting>
            )}
          </dl>
        )}
      </Part>

      <Part title="People">
        {lead.people.length === 0 ? (
          <Waiting>{running ? 'People search not done yet.' : 'No named contact found.'}</Waiting>
        ) : (
          <ul className="space-y-1 text-[14px]">
            {lead.people.map((p) => (
              <li key={p.linkedinUrl}>
                <span className="font-medium">{p.name}</span>
                <span className="text-ink-2">, {p.title}</span>
                {p.location && <span className="text-ink-2"> · {p.location}</span>}
                <span className="ml-2 text-[13px]">
                  <ExtLink href={p.linkedinUrl}>LinkedIn</ExtLink>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Part>

      <div className="@3xl:col-span-2">
        <Part title="First message (draft)">
          {!lead.draft ? (
            <Waiting>{running ? 'Draft comes after contacts.' : 'No draft: no contact was found for this buyer.'}</Waiting>
          ) : (
            <div className="border border-rule-2 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-3 py-2">
                <p className="min-w-0 text-[14px]">
                  <span className="text-ink-2">Subject: </span>
                  <span className="font-medium">{lead.draft.subject}</span>
                </p>
                <span className="flex flex-wrap gap-2">
                  {to && (
                    <a
                      href={`mailto:${to}?subject=${encodeURIComponent(lead.draft.subject)}&body=${encodeURIComponent(lead.draft.body)}`}
                      className="border border-ink bg-ink px-2.5 py-1 text-[13px] font-medium text-white hover:bg-white hover:text-ink"
                    >
                      Open in email
                    </a>
                  )}
                  <CopyDraft text={`Subject: ${lead.draft.subject}\n\n${lead.draft.body}`} />
                </span>
              </div>
              <p className="border-b border-rule px-3 py-1.5 text-[13px]">
                <span className="text-ink-2">To: </span>
                {to ? <span className="font-mono">{to}</span> : <span className="text-ink-2">no email found yet; send it through LinkedIn or their contact form</span>}
              </p>
              <p className="max-w-[72ch] whitespace-pre-wrap px-3 py-2.5 text-[14px] leading-relaxed">{lead.draft.body}</p>
            </div>
          )}
        </Part>
      </div>
    </div>
  );
}

export function LeadsTable({ leads, running }: { leads: Lead[]; running: boolean }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className="@container">
      <div aria-hidden className="lead-head border-b border-ink px-4 py-1.5 text-[12px] text-ink-2">
        <span className="text-right font-mono">#</span>
        <span>Fit</span>
        <span>Company</span>
        <span>Buyer</span>
        <span>Sells</span>
        <span>Top reason</span>
        <span />
      </div>
      <ol>
        {leads.map((lead, i) => {
          const isOpen = open.has(lead.id);
          const detailId = `lead-detail-${i}`;
          return (
            <li key={lead.id} className={`row-in border-b border-rule ${isOpen ? 'bg-white' : ''}`}>
              <div
                className="lead-row cursor-pointer px-4 py-2.5 hover:bg-navy-tint/50"
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest('a,button')) toggle(lead.id);
                }}
              >
                <span className="[grid-area:rank] pt-0.5 text-right font-mono text-[13px] text-ink-2">{i + 1}</span>
                <span className="[grid-area:score] flex items-center gap-2 @3xl:block">
                  <span className="sr-only">Fit score </span>
                  <span className="font-mono text-[15px] font-medium tabular-nums" title="Fit score out of 100, from customs facts">
                    {lead.fitScore}
                    <span className="text-[11px] font-normal text-ink-2">/100</span>
                  </span>
                  <span aria-hidden className="block h-1.5 w-14 bg-rule @3xl:mt-1 @3xl:w-full">
                    <span className="block h-full bg-go" style={{ width: `${Math.max(0, Math.min(100, lead.fitScore))}%` }} />
                  </span>
                </span>
                <span className="[grid-area:co] min-w-0">
                  <span className="block font-medium leading-snug">{lead.company}</span>
                  <ExtLink href={lead.url} className="inline-block max-w-full truncate align-top font-mono text-[12px]">
                    {shortUrl(lead.url)}
                  </ExtLink>
                </span>
                <span className="[grid-area:buyer] text-[13px] leading-snug">
                  {TYPE_LABEL[lead.buyerType]}
                  <span className="text-ink-2 @3xl:block">
                    <span className="@3xl:hidden"> · </span>
                    {lead.country ?? 'Country unknown'}
                  </span>
                  {matchedShipments(lead) > 0 && (
                    <span className="block text-[12px] text-go" title="Shipments from your competitors, per US customs records">
                      <span className="font-mono">{matchedShipments(lead).toLocaleString('en-US')}</span> shipments from rivals
                    </span>
                  )}
                  {lead.register && (
                    <span className="block text-[12px] text-go" title={lead.register.source}>
                      {lead.register.monthsActive != null ? (
                        <>
                          imported in <span className="font-mono">{lead.register.monthsActive}</span> of <span className="font-mono">{lead.register.period}</span> months
                        </>
                      ) : (
                        <>major importer{lead.register.year ? ` ${lead.register.year}` : ''}</>
                      )}
                    </span>
                  )}
                </span>
                <span className="[grid-area:sells] text-[13px] leading-snug">
                  {lead.sells || <span className="text-ink-2">{running ? '' : hasNoSite(lead) ? 'No website found' : 'Website not read'}</span>}
                </span>
                <span className="[grid-area:reason] text-[13px] leading-snug text-ink-2">{lead.reasons[0] ?? ''}</span>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={detailId}
                  aria-label={`${isOpen ? 'Hide' : 'Show'} details for ${lead.company}`}
                  onClick={() => toggle(lead.id)}
                  className="[grid-area:tog] flex items-center justify-center gap-1.5 self-start border border-rule-2 bg-white px-2 py-1 text-[13px] hover:border-ink @3xl:size-7 @3xl:p-0"
                >
                  <span className="@3xl:hidden">{isOpen ? 'Hide details' : 'Details, contacts and draft'}</span>
                  <svg aria-hidden viewBox="0 0 12 12" className={`size-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.75">
                    <path d="M2.5 4.5L6 8l3.5-3.5" />
                  </svg>
                </button>
              </div>
              {isOpen && <Detail lead={lead} running={running} id={detailId} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
