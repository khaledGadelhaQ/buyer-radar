import { z } from 'zod';
import { creditsLeft, OlostepError } from '@/lib/olostep';
import { runPipeline } from '@/lib/pipeline/run';
import { saveRun } from '@/lib/runs';
import type { RunEvent } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 300;

const Input = z.object({
  url: z
    .string()
    .max(300)
    .refine((u) => {
      try {
        const { protocol, hostname } = new URL(u);
        return (protocol === 'http:' || protocol === 'https:') && hostname.includes('.');
      } catch {
        return false;
      }
    }, 'Enter a full website address, for example https://www.example.com'),
  markets: z.array(z.string().min(2).max(40)).min(1).max(3),
});

// One run at a time: each run spends Olostep credits.
// shortcut: in-memory flag, enough for one local server; needs auth and a real limiter before hosting.
let busy = false;

// Public demo (PUBLIC_DEMO=1): anyone can press the button, and every run spends credits.
// shortcut: per-visitor count lives in memory per server instance; use a shared store for a real limit.
const DEMO_MIN_CREDITS = Number(process.env.DEMO_MIN_CREDITS ?? 550); // a lean three-market run costs up to about 500
const DEMO_RUNS_PER_VISITOR = 2;
const runsByVisitor = new Map<string, number>();
const SAMPLE_HINT = 'Open one of the sample runs under the form, or run the app yourself from the GitHub repo.';

/** POST { url, markets } -> newline-delimited JSON stream of RunEvent. */
export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' }, { status: 400 });
  }
  if (busy) return Response.json({ error: 'Another run is in progress. Try again in a few minutes.' }, { status: 429 });
  if (process.env.PUBLIC_DEMO === '1') {
    const visitor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const used = runsByVisitor.get(visitor) ?? 0;
    if (used >= DEMO_RUNS_PER_VISITOR) {
      return Response.json({ error: `This demo allows ${DEMO_RUNS_PER_VISITOR} live runs per visitor. ${SAMPLE_HINT}` }, { status: 429 });
    }
    // If the balance cannot be read, let the run try: it fails with a plain message if credits are gone.
    const left = await creditsLeft().catch(() => null);
    if (left !== null && left < DEMO_MIN_CREDITS) {
      return Response.json({ error: `The live demo has used its Olostep credits for now. ${SAMPLE_HINT}` }, { status: 429 });
    }
    if (busy) return Response.json({ error: 'Another run is in progress. Try again in a few minutes.' }, { status: 429 });
    runsByVisitor.set(visitor, used + 1);
  }
  busy = true;

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (e: RunEvent) => {
        if (!open) return;
        try {
          controller.enqueue(enc.encode(JSON.stringify(e) + '\n'));
        } catch {
          open = false; // client went away; let the run finish and save
        }
      };
      try {
        await saveRun(await runPipeline(parsed.data, emit));
      } catch (err) {
        console.error(err);
        // Olostep's reply stays in the server log; the browser gets a plain message.
        const message =
          err instanceof OlostepError
            ? `The web data service answered with an error (${err.status}) while reading a page. Please try again.`
            : err instanceof Error
              ? err.message
              : 'The run failed';
        emit({ type: 'error', message });
      } finally {
        busy = false;
        if (open) controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
