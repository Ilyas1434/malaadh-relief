import { json, sameOrigin, signedIn } from "@/lib/admin/auth";
import { lastStatus, ready, sync } from "@/lib/books/sync";

/** Whether the books are connected, and how the last sync went. */
export async function GET(request: Request) {
  if (!signedIn(request)) return json({ error: "Sign in first." }, 401);
  return json({ ready: ready(), status: await lastStatus() });
}

/** Files anything in Givebutter that is not in the books yet. */
export async function POST(request: Request) {
  if (!sameOrigin(request) || !signedIn(request)) return json({ error: "Sign in first." }, 401);
  return json({ ready: ready(), status: await sync("run") });
}
