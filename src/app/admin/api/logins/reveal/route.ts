import { checkPassword, json, sameOrigin, signedIn, unlockCookie, unlocked } from "@/lib/admin/auth";
import { recordFailure, tooManyAttempts } from "@/lib/admin/throttle";
import { load, vaultReady } from "@/lib/admin/vault";

/**
 * One saved password, for one login. Being signed in is not enough: the admin password
 * has to be typed again, and wrong tries count towards the same lockout as signing in.
 * After a right one, passwords can be shown for five minutes without typing it again.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request) || !signedIn(request)) return json({ error: "Sign in first." }, 401);
  if (!vaultReady()) return json({ error: "Tech logins are not set up yet." }, 503);
  const body = (await request.json().catch(() => null)) as { id?: unknown; adminPassword?: unknown } | null;

  let headers: Record<string, string> = {};
  if (!unlocked(request)) {
    if (typeof body?.adminPassword !== "string") return json({ locked: true }, 403);
    if (await tooManyAttempts(request)) return json({ error: "Too many tries. Wait 15 minutes and try again." }, 429);
    if (!(await checkPassword(body.adminPassword.slice(0, 200)))) {
      await recordFailure(request);
      return json({ error: "That admin password is not right.", locked: true }, 401);
    }
    headers = { "set-cookie": unlockCookie() };
  }
  const login = (await load()).find((l) => l.id === body?.id);
  if (!login) return json({ error: "That login was not found. Reload the page." }, 404, headers);
  return json({ password: login.password }, 200, headers);
}
