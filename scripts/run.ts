// Run the pipeline from the terminal: pnpm exec tsx scripts/run.ts https://exporter.example "United States"
import { runPipeline } from '../src/lib/pipeline/run';
import { saveRun } from '../src/lib/runs';

const [url, ...markets] = process.argv.slice(2);
if (!url) throw new Error('usage: tsx scripts/run.ts <exporter url> [market ...]');

const t = Date.now();
const run = await runPipeline({ url, markets: markets.length ? markets : ['United States'] }, (e) => {
  const at = `${((Date.now() - t) / 1000).toFixed(0).padStart(3)}s`;
  if (e.type === 'step') console.log(`${at} [${e.step}] ${e.status}: ${e.message}`);
  else if (e.type === 'log') console.log(`${at}   ${e.message}`);
  else if (e.type === 'profile') console.log(`${at}   profile: ${JSON.stringify(e.profile)}`);
  else if (e.type === 'error') console.log(`${at} ERROR ${e.message}`);
});
await saveRun(run);

const byEndpoint = new Map<string, { n: number; credits: number }>();
for (const c of run.calls) {
  const x = byEndpoint.get(c.endpoint) ?? { n: 0, credits: 0 };
  x.n++;
  x.credits += c.credits;
  byEndpoint.set(c.endpoint, x);
}
console.log(`\nrun ${run.id}: ${run.leads.length} leads, ${run.creditsUsed} credits, ${((Date.now() - t) / 1000).toFixed(0)}s`);
for (const [k, v] of byEndpoint) console.log(`  ${k}: ${v.n} calls, ${v.credits} credits`);
for (const l of run.leads) {
  console.log(`\n${l.fitScore}  ${l.company}  ${l.url}  [${l.buyerType}]`);
  console.log(`    sells: ${l.sells}`);
  for (const r of l.reasons) console.log(`    - ${r}`);
  for (const ev of l.evidence) console.log(`    > (${ev.source}) ${ev.quote}`);
  for (const p of l.people) console.log(`    @ ${p.name}, ${p.title}, ${p.linkedinUrl}`);
  if (l.contact?.emails.length) console.log(`    emails: ${l.contact.emails.join(', ')}`);
  if (l.draft) console.log(`    draft: ${l.draft.subject} | ${l.draft.body.replace(/\n+/g, ' / ').slice(0, 400)}`);
}
