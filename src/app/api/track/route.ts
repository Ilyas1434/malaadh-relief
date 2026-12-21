import { json, sameOrigin } from "@/lib/admin/auth";
import { exists, KINDS, record, SITE } from "@/lib/admin/stats";

/**
 * The site reports here when a page was opened from a QR code, when the donate form was
 * opened, and how far through the form the visitor got. Only the step and the QR code (if
 * there was one) are kept: nothing about the visitor. Reports for codes that do not exist
 * are dropped.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false }, 403);
  const body = (await request.json().catch(() => null)) as { code?: unknown; kind?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  const kind = KINDS.find((k) => k === body?.kind) ?? null;
  if (!kind) return json({ ok: false }, 400);
  // No code means the visitor did not come from a QR code. A scan always has one.
  if (code === "" ? kind === "scan" : !(await exists(code))) return json({ ok: false }, 400);
  await record(code || SITE, kind);
  return json({ ok: true });
}
