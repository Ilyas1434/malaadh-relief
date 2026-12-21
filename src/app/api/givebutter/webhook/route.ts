import { createHmac } from "node:crypto";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { json } from "@/lib/admin/auth";
import { sameSecret } from "@/lib/books/key";
import { sync } from "@/lib/books/sync";

/**
 * Givebutter calls this when a gift goes through or is refunded. What it sends is not
 * trusted or read: the call only prompts a sync, which reads Givebutter itself. The caller
 * must still present the webhook's signing secret, either as it is or as a signature of
 * the body made with it, so strangers cannot set syncs off.
 */
export async function POST(request: Request) {
  const secret = process.env.GIVEBUTTER_WEBHOOK_SECRET ?? "";
  const given = request.headers.get("signature") ?? "";
  const body = await request.text();
  const signed = secret ? createHmac("sha256", secret).update(body).digest("hex") : "";
  if (!sameSecret(given, secret) && !sameSecret(given.replace(/^sha256=/, ""), signed)) return json({ ok: false }, 401);

  // Answer straight away and let the sync finish in the background, so Givebutter never times out and retries.
  const run = sync("run").catch(() => {});
  try {
    (await getCloudflareContext({ async: true })).ctx.waitUntil(run);
  } catch {
    await run;
  }
  return json({ ok: true });
}
