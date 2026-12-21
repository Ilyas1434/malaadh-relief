import { randomBytes } from "node:crypto";
import * as store from "./store";

/**
 * QR codes and what happens after someone scans one.
 *
 * Each QR code is a short code with a label ("Jummah table, Dec 5"). It points at
 * /q/<code>, which opens the donate page. The site reports steps back, with nothing about
 * the visitor attached: that the page was opened from that code (a scan), that the donate
 * form was opened (a click), that an amount was chosen and the payment step reached (pay),
 * and that a gift went through (gift).
 * Visitors who did not come from a QR code are counted the same way, under one shared name.
 * Each report is one small marker in the admin store, and the numbers are counted from the markers.
 */

export type Kind = "scan" | "click" | "pay" | "gift";
export const KINDS: Kind[] = ["scan", "click", "pay", "gift"];
export type Code = { code: string; label: string; created: number };
export type CodeStats = Code & { scans: number; clicks: number; pays: number; gifts: number; lastScan: number | null };
/** How far visitors got through the donate form, for the whole site, and since when it has been counted. */
export type Funnel = { opened: number; paying: number; gave: number; since: number | null };

// Steps by visitors who did not come from a QR code are filed under this name. It can never be a real code.
export const SITE = "_site";

export const CODE = /^[a-z0-9]{6}$/;
const CODES = "qr/codes/";
const EVENTS = "qr/events/";
// A ceiling on how many markers are read when counting, so a flood cannot stall the page.
const MAX_EVENTS = 20_000;

export async function codes(): Promise<Code[]> {
  const items = await store.list(CODES, 500);
  const read = await Promise.all(
    items.map(async (i) => {
      try {
        return JSON.parse((await store.get(i.key)) ?? "null") as Code | null;
      } catch {
        return null;
      }
    }),
  );
  return read.filter((c): c is Code => Boolean(c && CODE.test(c.code))).sort((a, b) => b.created - a.created);
}

export async function exists(code: string) {
  return CODE.test(code) && store.exists(`${CODES}${code}.json`);
}

export async function create(label: string): Promise<Code> {
  // Letters and digits that cannot be mistaken for each other when read aloud or typed.
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const code = Array.from(randomBytes(6), (b) => alphabet[b % alphabet.length]).join("");
  const made: Code = { code, label, created: Date.now() };
  await store.put(`${CODES}${code}.json`, JSON.stringify(made), "application/json");
  return made;
}

/** Removes a code and everything counted for it. A printed copy of it stops counting but still opens the donate page. */
export async function remove(code: string) {
  if (!CODE.test(code)) return;
  const events = await store.list(`${EVENTS}${code}/`, MAX_EVENTS);
  await store.remove([`${CODES}${code}.json`, ...events.map((e) => e.key)]);
}

export async function record(code: string, kind: Kind) {
  await store.put(`${EVENTS}${code}/${kind}/${Date.now()}-${store.tail()}.txt`, "1", "text/plain");
}

export async function stats(): Promise<{ codes: CodeStats[]; funnel: Funnel }> {
  const list = await codes();
  const events = (await store.list(EVENTS, MAX_EVENTS)).map((e) => {
    const [code, kind] = e.key.slice(EVENTS.length).split("/");
    return { code, kind: kind as Kind, at: e.at };
  });
  const count = (from: typeof events, kind: Kind) => from.filter((e) => e.kind === kind).length;
  // The form's own steps were first counted later than scans and presses, so the funnel starts there.
  const steps = events.filter((e) => e.kind === "pay" || e.kind === "gift" || e.code === SITE);
  const since = steps.length ? Math.min(...steps.map((e) => e.at)) : null;
  const counted = since === null ? [] : events.filter((e) => e.at >= since);
  return {
    codes: list.map((c) => {
      const mine = events.filter((e) => e.code === c.code);
      const scans = mine.filter((e) => e.kind === "scan");
      return {
        ...c,
        scans: scans.length,
        clicks: count(mine, "click"),
        pays: count(mine, "pay"),
        gifts: count(mine, "gift"),
        lastScan: scans.length ? Math.max(...scans.map((e) => e.at)) : null,
      };
    }),
    funnel: { opened: count(counted, "click"), paying: count(counted, "pay"), gave: count(counted, "gift"), since },
  };
}
