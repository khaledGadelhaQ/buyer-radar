import { z } from 'zod';
import { createMonitor } from '@/lib/olostep';
import { loadRun, saveRun } from '@/lib/runs';

export const runtime = 'nodejs';

const Input = z.object({ runId: z.string().max(16), email: z.email().max(200) });

/**
 * POST { runId, email } -> { id, status, watching }.
 * Creates one weekly Olostep monitor on the customs page of the competitor that supplies
 * the most leads in this run, so the exporter hears when that competitor gains a new US buyer.
 */
export async function POST(req: Request) {
  // A monitor sends email and keeps spending credits, so strangers must not be able to create one.
  if (process.env.PUBLIC_DEMO === '1') {
    return Response.json({ error: 'The weekly watch is switched off on the public demo. Run the app yourself to use it.' }, { status: 403 });
  }
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Enter a valid email address' }, { status: 400 });
  const run = await loadRun(parsed.data.runId);
  if (!run) return Response.json({ error: 'Run not found' }, { status: 404 });
  // One monitor per run: each one keeps spending credits and sending email.
  if (run.monitorId) return Response.json({ error: 'A weekly watch is already set up for this run.' }, { status: 409 });

  const counts = new Map<string, { name: string; n: number }>();
  for (const lead of run.leads) {
    for (const s of lead.customs?.matchedSuppliers ?? []) {
      counts.set(s.url, { name: s.name, n: (counts.get(s.url)?.n ?? 0) + 1 });
    }
  }
  const top = [...counts.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  if (!top) return Response.json({ error: 'This run has no customs-record leads to watch' }, { status: 400 });

  try {
    const monitor = await createMonitor({
      query: `Watch ${top[0]} and tell me when a new company appears in the Customers list of ${top[1].name}`,
      frequency: 'every monday at 9am',
      email: parsed.data.email,
      includeUrls: [top[0]],
    });
    await saveRun({ ...run, monitorId: monitor.id });
    return Response.json({ id: monitor.id, status: monitor.status, watching: top[1].name });
  } catch (err) {
    console.error(err);
    return Response.json({ error: 'Could not set up the weekly watch. Please try again.' }, { status: 502 });
  }
}
