import { randomBytes } from "node:crypto";
import { del, list, put } from "@vercel/blob";

/**
 * QR codes and what happens after someone scans one.
 *
 * Each QR code is a short code with a label ("Jummah table, Dec 5"). It points at
 * /q/<code>, which opens the donate page. The donate page reports two things back, with
 * nothing about the visitor attached: that the page was opened from that code (a scan),
 * and that "Donate now" was pressed (a click). Each report is one small marker in the
 * upload store, and the numbers are counted from the markers.
 */

export type Kind = "scan" | "click";
export type Code = { code: string; label: string; created: number };
export type CodeStats = Code & { scans: number; clicks: number; lastScan: number | null };

export const CODE = /^[a-z0-9]{6}$/;
const CODES = "qr/codes/";
const EVENTS = "qr/events/";
// A ceiling on how many markers are read when counting, so a flood cannot stall the page.
const MAX_EVENTS = 20_000;

// Without the upload store (local development with no token) everything lives in memory.
const stored = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const localCodes: Code[] = [];
const localEvents: { code: string; kind: Kind; at: number }[] = [];

async function all(prefix: string, max: number) {
  const out: { pathname: string; url: string; uploadedAt: Date }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, limit: 1000, cursor });
    out.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor && out.length < max);
  return out;
}

export async function codes(): Promise<Code[]> {
  if (!stored()) return [...localCodes];
  const blobs = await all(CODES, 500);
  const read = await Promise.all(
    blobs.map(async (b) => {
      try {
        return (await (await fetch(b.url, { cache: "no-store" })).json()) as Code;
      } catch {
        return null;
      }
    }),
  );
  return read.filter((c): c is Code => Boolean(c && CODE.test(c.code))).sort((a, b) => b.created - a.created);
}

export async function exists(code: string) {
  if (!CODE.test(code)) return false;
  if (!stored()) return localCodes.some((c) => c.code === code);
  const { blobs } = await list({ prefix: `${CODES}${code}.json`, limit: 1 });
  return blobs.length > 0;
}

export async function create(label: string): Promise<Code> {
  // Letters and digits that cannot be mistaken for each other when read aloud or typed.
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const code = Array.from(randomBytes(6), (b) => alphabet[b % alphabet.length]).join("");
  const made: Code = { code, label, created: Date.now() };
  if (!stored()) localCodes.push(made);
  else await put(`${CODES}${code}.json`, JSON.stringify(made), { access: "public", addRandomSuffix: false, contentType: "application/json" });
  return made;
}

/** Removes a code and everything counted for it. A printed copy of it stops counting but still opens the donate page. */
export async function remove(code: string) {
  if (!CODE.test(code)) return;
  if (!stored()) {
    localCodes.splice(0, localCodes.length, ...localCodes.filter((c) => c.code !== code));
    localEvents.splice(0, localEvents.length, ...localEvents.filter((e) => e.code !== code));
    return;
  }
  const blobs = [...(await all(`${CODES}${code}.json`, 10)), ...(await all(`${EVENTS}${code}/`, MAX_EVENTS))];
  for (let i = 0; i < blobs.length; i += 500) await del(blobs.slice(i, i + 500).map((b) => b.url));
}

export async function record(code: string, kind: Kind) {
  if (!stored()) {
    localEvents.push({ code, kind, at: Date.now() });
    return;
  }
  await put(`${EVENTS}${code}/${kind}/${Date.now()}.txt`, "1", { access: "public", addRandomSuffix: true, contentType: "text/plain" });
}

export async function stats(): Promise<CodeStats[]> {
  const list = await codes();
  const events = stored()
    ? (await all(EVENTS, MAX_EVENTS)).map((b) => {
        const [code, kind] = b.pathname.slice(EVENTS.length).split("/");
        return { code, kind: kind as Kind, at: b.uploadedAt.getTime() };
      })
    : localEvents;
  return list.map((c) => {
    const mine = events.filter((e) => e.code === c.code);
    const scans = mine.filter((e) => e.kind === "scan");
    return {
      ...c,
      scans: scans.length,
      clicks: mine.filter((e) => e.kind === "click").length,
      lastScan: scans.length ? Math.max(...scans.map((e) => e.at)) : null,
    };
  });
}
