import { z } from 'zod';
import { OlostepError } from '@/lib/olostep';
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

/** POST { url, markets } -> newline-delimited JSON stream of RunEvent. */
export async function POST(req: Request) {
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' }, { status: 400 });
  }
  if (busy) return Response.json({ error: 'Another run is in progress. Try again in a few minutes.' }, { status: 429 });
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
