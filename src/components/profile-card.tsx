import type { ExporterProfile } from '@/lib/types';
import { ExtLink, shortUrl } from './ext-link';
import { Panel } from './panel';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-0.5 py-1 sm:grid-cols-[7rem_1fr]">
      <dt className="text-[13px] text-ink-2">{label}</dt>
      <dd className="text-[14px]">{children}</dd>
    </div>
  );
}

const list = (items: string[]) => (items.length ? items.join(' · ') : <span className="text-ink-2">Not stated on the site</span>);

const pathOf = (u: string) => {
  try {
    return new URL(u).pathname;
  } catch {
    return u;
  }
};

export function ProfileCard({ profile }: { profile: ExporterProfile }) {
  const host = profile.sourcePages[0] ? shortUrl(profile.sourcePages[0]).split('/')[0] : '';
  return (
    <Panel no={3} title="Exporter profile" aside="Read from the exporter site">
      <div className="@container">
        <div className="grid gap-x-8 gap-y-2 px-4 pb-3 pt-3 @3xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div>
            <p className="font-serif text-[20px] font-semibold leading-snug">
              {profile.company}
              <span className="ml-2 font-sans text-[14px] font-normal text-ink-2">{profile.country}</span>
            </p>
            <p className="mt-1 max-w-[70ch] text-[14px]">{profile.summary}</p>
            {profile.sourcePages.length > 0 && (
              <p className="mt-2 text-[12px] text-ink-2">
                Sources on <span className="font-mono">{host}</span>:{' '}
                {profile.sourcePages.map((u, i) => (
                  <span key={u}>
                    {i > 0 && ' · '}
                    <ExtLink href={u} className="font-mono">
                      {pathOf(u)}
                    </ExtLink>
                  </span>
                ))}
              </p>
            )}
          </div>
          <dl className="divide-y divide-rule/70 border-t border-rule @3xl:border-t-0">
            <Row label="Products">{list(profile.products)}</Row>
            <Row label="Materials">{list(profile.materials)}</Row>
            <Row label="Certifications">{list(profile.certifications)}</Row>
            <Row label="Capacity">{profile.capacity ?? <span className="text-ink-2">Not stated on the site</span>}</Row>
            <Row label="Searched for">
              {profile.searchTerms.length ? (
                <>
                  <span className="text-ink-2">US customs records for: </span>
                  {profile.searchTerms.map((t, i) => (
                    <span key={t}>
                      {i > 0 && ', '}
                      <span className="font-mono text-[13px]">{t}</span>
                    </span>
                  ))}
                  {profile.hsCodes?.length ? <span className="text-ink-2"> · HS {profile.hsCodes.join(', ')}</span> : null}
                  {profile.competitorCountries?.length ? (
                    <span className="text-ink-2"> · competitors in {profile.competitorCountries.join(', ')}</span>
                  ) : null}
                </>
              ) : (
                <span className="text-ink-2">No search terms</span>
              )}
            </Row>
          </dl>
        </div>
      </div>
    </Panel>
  );
}
