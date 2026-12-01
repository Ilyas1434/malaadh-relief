import { json, sameOrigin } from "@/lib/admin/auth";
import { exists, record, type Kind } from "@/lib/admin/stats";

/**
 * The donate page reports here when it was opened from a QR code, and when "Donate now"
 * was pressed after that. Only the code and which of the two it was are kept: nothing
 * about the visitor. Reports for codes that do not exist are dropped.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false }, 403);
  const body = (await request.json().catch(() => null)) as { code?: unknown; kind?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  const kind = body?.kind === "scan" || body?.kind === "click" ? (body.kind as Kind) : null;
  if (!kind || !(await exists(code))) return json({ ok: false }, 400);
  await record(code, kind);
  return json({ ok: true });
}
