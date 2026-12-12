import { z } from 'zod';
import { createMonitor } from '@/lib/olostep';
import { loadRun } from '@/lib/runs';

export const runtime = 'nodejs';

const Input = z.object({ runId: z.string().max(16), email: z.email().max(200) });

/**
 * POST { runId, email } -> { id, status, watching }.
 * Creates one weekly Olostep monitor on the customs page of the competitor that supplies
 * the most leads in this run, so the exporter hears when that competitor gains a new US buyer.
 */
export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Enter a valid email address' }, { status: 400 });
  const run = await loadRun(parsed.data.runId);
  if (!run) return Response.json({ error: 'Run not found' }, { status: 404 });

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
    return Response.json({ id: monitor.id, status: monitor.status, watching: top[1].name });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : 'Could not create the monitor' }, { status: 502 });
  }
}
