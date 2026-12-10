import { json, sameOrigin, signedIn } from "@/lib/admin/auth";
import { LIMITS, load, MAX_LOGINS, newId, save, STARTERS, toRow, vaultReady, type Login } from "@/lib/admin/vault";

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max + 1) : "");
const oneLine = (v: string) => v.replace(/\s+/g, " ");

/** Reads the fields of one login, or returns an error message. */
function fields(raw: Record<string, unknown>): Omit<Login, "id" | "password" | "updated"> | string {
  const f = {
    service: oneLine(text(raw.service, LIMITS.service)),
    url: text(raw.url, LIMITS.url),
    username: oneLine(text(raw.username, LIMITS.username)),
    twoFactor: oneLine(text(raw.twoFactor, LIMITS.twoFactor)),
    owner: oneLine(text(raw.owner, LIMITS.owner)),
    notes: text(raw.notes, LIMITS.notes),
  };
  if (f.service.length < 1) return "Give it a name, such as “GitHub”.";
  for (const [k, max] of Object.entries(LIMITS)) {
    if (k !== "password" && (f as Record<string, string>)[k]?.length > max) return `That ${k === "twoFactor" ? "two-step" : k} is too long.`;
  }
  if (f.url) {
    try {
      const u = new URL(f.url.startsWith("http") ? f.url : `https://${f.url}`);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
      f.url = u.toString();
    } catch {
      return "That web address does not look right.";
    }
  }
  return f;
}

const notReady = () => json({ ready: false, logins: [] });

/** Every saved login, without passwords. */
export async function GET(request: Request) {
  if (!signedIn(request)) return json({ error: "Sign in first." }, 401);
  if (!vaultReady()) return notReady();
  try {
    return json({ ready: true, logins: (await load()).map(toRow) });
  } catch {
    return json({ error: "The saved logins could not be opened." }, 500);
  }
}

/**
 * Adds or changes a login. `password` left out keeps the saved one, an empty string removes
 * it. `{ starters: true }` fills an empty list with the usual accounts, with nothing filled in.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request) || !signedIn(request)) return json({ error: "Sign in first." }, 401);
  if (!vaultReady()) return json({ error: "Tech logins are not set up yet. Run pnpm admin:setup." }, 503);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return json({ error: "That was not recognised." }, 400);
  const logins = await load();

  if (body.starters === true) {
    if (logins.length > 0) return json({ error: "The list already has logins in it." }, 400);
    const now = Date.now();
    const made = STARTERS.map((s) => ({ id: newId(), ...s, username: "", password: "", twoFactor: "", owner: "", notes: "", updated: now }));
    await save(made);
    return json({ logins: made.map(toRow) });
  }

  const f = fields(body);
  if (typeof f === "string") return json({ error: f }, 400);
  let password: string | undefined;
  if (body.password !== undefined) {
    if (typeof body.password !== "string" || body.password.length > LIMITS.password) return json({ error: "That password is too long." }, 400);
    password = body.password;
  }

  if (typeof body.id === "string") {
    const at = logins.findIndex((l) => l.id === body.id);
    if (at === -1) return json({ error: "That login was not found. Reload the page." }, 404);
    logins[at] = { ...logins[at], ...f, ...(password === undefined ? {} : { password }), updated: Date.now() };
  } else {
    if (logins.length >= MAX_LOGINS) return json({ error: `There are already ${MAX_LOGINS} logins.` }, 400);
    logins.push({ id: newId(), ...f, password: password ?? "", updated: Date.now() });
  }
  await save(logins);
  return json({ logins: logins.map(toRow) });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request) || !signedIn(request)) return json({ error: "Sign in first." }, 401);
  if (!vaultReady()) return json({ error: "Tech logins are not set up yet." }, 503);
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const logins = await load();
  const kept = logins.filter((l) => l.id !== body?.id);
  if (kept.length === logins.length) return json({ error: "That login was not found. Reload the page." }, 404);
  await save(kept);
  return json({ logins: kept.map(toRow) });
}
