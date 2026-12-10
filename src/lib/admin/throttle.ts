import { createHash } from "node:crypto";
import * as store from "./store";

/**
 * Limits on wrong passwords, so the password cannot be guessed by trying thousands.
 *
 * Each failed sign-in leaves a small marker in the admin store. A visitor with five
 * recent failures, or the whole portal with thirty, is told to wait. Markers are kept in
 * storage because the site's servers do not share memory between requests.
 */

const WINDOW = 15 * 60_000;
const PER_VISITOR = 5;
const OVERALL = 30;
const PREFIX = "sign-in-failures/";

function visitor(request: Request) {
  const ip =
    request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 24);
}

async function recent(): Promise<{ who: string; at: number }[]> {
  const markers = await store.list(PREFIX, 1000);
  const old = markers.filter((m) => Date.now() - m.at > WINDOW * 4);
  if (old.length) await store.remove(old.map((m) => m.key)).catch(() => {});
  return markers
    .filter((m) => Date.now() - m.at < WINDOW)
    .map((m) => ({ who: m.key.slice(PREFIX.length).split("/")[0], at: m.at }));
}

export async function tooManyAttempts(request: Request) {
  const who = visitor(request);
  const failures = await recent();
  return failures.length >= OVERALL || failures.filter((f) => f.who === who).length >= PER_VISITOR;
}

export async function recordFailure(request: Request) {
  await store.put(`${PREFIX}${visitor(request)}/${Date.now()}-${store.tail()}.txt`, "x", "text/plain");
}
