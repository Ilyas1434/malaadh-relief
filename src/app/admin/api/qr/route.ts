import { json, sameOrigin, signedIn } from "@/lib/admin/auth";
import { CODE, codes, create, remove, stats } from "@/lib/admin/stats";

/** Every QR code with its scans and what followed, and how far visitors get through the donate form. */
export async function GET(request: Request) {
  if (!signedIn(request)) return json({ error: "Sign in first." }, 401);
  return json(await stats());
}

/** Makes a new QR code with a label, such as the event it will be printed for. */
export async function POST(request: Request) {
  if (!sameOrigin(request) || !signedIn(request)) return json({ error: "Sign in first." }, 401);
  const body = (await request.json().catch(() => null)) as { label?: unknown } | null;
  const label = typeof body?.label === "string" ? body.label.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";
  if (label.length < 1 || label.length > 60) return json({ error: "Give the QR code a name, up to 60 characters." }, 400);
  if ((await codes()).length >= 100) return json({ error: "There are already 100 QR codes. Delete one you no longer use." }, 400);
  return json({ code: await create(label) });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request) || !signedIn(request)) return json({ error: "Sign in first." }, 401);
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  if (typeof body?.code !== "string" || !CODE.test(body.code)) return json({ error: "Unknown QR code." }, 400);
  await remove(body.code);
  return json({ ok: true });
}
