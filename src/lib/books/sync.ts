import * as store from "@/lib/admin/store";
import { accounts, addAccount, addJournal, connected, findJournal, type Account, type Line } from "./zoho";

/**
 * Keeps the books (Zoho Books) in step with online giving (Givebutter).
 *
 * Money moves donor -> Givebutter -> the bank. The books record it in two steps:
 *
 *  1. Each gift: the fund's "Donations" account goes up, and so does the "Givebutter"
 *     account, which stands for money Givebutter is holding for us.
 *  2. Each payout: the "Givebutter" account goes down by the gifts in that payout, the bank
 *     account goes up by what actually arrived, and the difference is filed as payment
 *     processing fees. Fees are taken from the real payout, not from each gift, so the bank
 *     account in the books always matches the bank statement.
 *
 * Every run reads Givebutter afresh and files only what is missing, so running it twice, or
 * a webhook arriving twice, changes nothing. What has been filed is remembered in the private
 * store, and each journal carries the Givebutter number as its reference as a second guard.
 * Nothing about donors is sent to the books: a gift is filed by its number, fund and amount.
 */

const GIVEBUTTER = "https://api.givebutter.com/v1";
const GIFTS = "books/gifts/";
const PAYOUTS = "books/payouts/";
const STATUS = "books/status.json";
const LOCK = "books/lock.json";
// The most filed in one run. A backlog larger than this is finished over the next runs.
const BATCH = 40;

// Account names in the books. Renaming one in Zoho makes the next run create it again, so rename here too.
const CLEARING = "Givebutter";
// Only used when the books have no bank account to pay out to, or more than one and none named for the bank.
const BANK = "Bank of America Checking";
const FEES = "Payment Processing Fees";
const income = (fund: string) => `Donations: ${fund}`.slice(0, 100);

type Gift = {
  id: string | number;
  number?: string | number | null;
  status?: string | null;
  amount?: number | null;
  currency?: string | null;
  transacted_at?: string | null;
  timezone?: string | null;
  fund_id?: string | number | null;
  is_offline?: boolean | null;
  payout_id?: string | number | null;
  transactions?: { refunded?: unknown }[] | null;
};
type Payout = { id: string | number; status?: string | null; amount?: number | null; payout?: number | null; currency?: string | null; paid_at?: string | null };
type Fund = { id: string | number | null; name: string };
type Filed = { journal: string; amount: number; at: number };

export type Mode = "run" | "dry" | "status";
export type Status = {
  at: number;
  ok: boolean;
  /** Filed in this run. */
  gifts: number;
  payouts: number;
  /** Still to file after this run. */
  waiting: { gifts: number; payouts: number };
  /** Filed in total. */
  total: { gifts: number; payouts: number };
  /** Things a person has to look at. */
  attention: string[];
  error?: string;
};

const cents = (n: number) => Math.round(n * 100) / 100;
const day = (iso: string, zone = "America/Chicago") => {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
};

async function every<T>(path: string, key: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 100; page++) {
    const res = await fetch(`${GIVEBUTTER}${path}?per_page=100&page=${page}`, { headers: { authorization: `Bearer ${key}`, accept: "application/json" }, cache: "no-store" });
    if (!res.ok) throw new Error(`Givebutter answered with an error (${res.status}).`);
    const body = (await res.json()) as { data: T[]; meta?: { last_page?: number } };
    out.push(...body.data);
    if (!body.data.length || page >= (body.meta?.last_page ?? page)) break;
  }
  return out;
}

const refunded = (g: Gift) => g.status !== "succeeded" || (g.transactions ?? []).some((t) => t.refunded === true);
const paid = (p: Payout) => Boolean(p.paid_at) && !["pending", "failed", "canceled", "cancelled"].includes(String(p.status ?? "").toLowerCase());

async function filed(prefix: string): Promise<Map<string, Filed>> {
  const items = await store.list(prefix, 20_000);
  const read = await Promise.all(
    items.map(async (i) => {
      try {
        return [i.key.slice(prefix.length).replace(/\.json$/, ""), JSON.parse((await store.get(i.key)) ?? "null") as Filed | null] as const;
      } catch {
        return [i.key, null] as const;
      }
    }),
  );
  return new Map(read.filter((r): r is readonly [string, Filed] => Boolean(r[1])));
}

export async function lastStatus(): Promise<Status | null> {
  try {
    return JSON.parse((await store.get(STATUS)) ?? "null") as Status | null;
  } catch {
    return null;
  }
}

export const ready = () => connected() && Boolean(process.env.GIVEBUTTER_API_KEY);

/**
 * "run" files what is missing. "dry" works out what a run would file and files nothing.
 * "status" also lists the accounts the books have now.
 */
export async function sync(mode: Mode = "run"): Promise<Status & { busy?: boolean; plan?: unknown; accounts?: unknown }> {
  const blank: Status = { at: Date.now(), ok: false, gifts: 0, payouts: 0, waiting: { gifts: 0, payouts: 0 }, total: { gifts: 0, payouts: 0 }, attention: [] };
  if (!ready()) return { ...blank, error: "The books are not connected yet. Run pnpm zoho:setup and pnpm givebutter:setup." };

  if (mode === "run") {
    // One run at a time. A lock left behind by a run that died is ignored after a minute.
    try {
      const lock = JSON.parse((await store.get(LOCK)) ?? "null") as { at?: number } | null;
      if (lock?.at && lock.at > Date.now() - 60_000) return { ...((await lastStatus()) ?? blank), busy: true };
    } catch {
      // An unreadable lock is treated as none.
    }
    await store.put(LOCK, JSON.stringify({ at: Date.now() }), "application/json");
  }

  const status: Status = { ...blank, ok: true };
  let plan: unknown;
  let listed: Account[] | undefined;
  try {
    const key = process.env.GIVEBUTTER_API_KEY as string;
    const [gifts, payouts, funds, doneGifts, donePayouts] = await Promise.all([
      every<Gift>("/transactions", key),
      every<Payout>("/payouts", key),
      every<Fund>("/funds", key),
      filed(GIFTS),
      filed(PAYOUTS),
    ]);
    const fundName = new Map(funds.map((f) => [String(f.id), f.name]));
    const ref = (g: Gift) => String(g.number ?? g.id);

    const online = gifts.filter((g) => !g.is_offline && (g.amount ?? 0) > 0);
    for (const g of online) {
      if (doneGifts.has(ref(g)) && refunded(g)) status.attention.push(`Gift ${ref(g)} was refunded after it was filed. Reverse journal GB-${ref(g)} in Zoho Books.`);
      else if (!refunded(g) && (g.currency ?? "USD") !== "USD") status.attention.push(`Gift ${ref(g)} is in ${g.currency}, not US dollars. File it by hand.`);
    }
    const newGifts = online
      .filter((g) => !refunded(g) && (g.currency ?? "USD") === "USD" && g.transacted_at && !doneGifts.has(ref(g)))
      .sort((a, b) => String(a.transacted_at).localeCompare(String(b.transacted_at)));
    const newPayouts = payouts.filter((p) => paid(p) && !donePayouts.has(String(p.id))).sort((a, b) => String(a.paid_at).localeCompare(String(b.paid_at)));

    if (mode !== "run") {
      plan = {
        gifts: newGifts.map((g) => ({ ref: `GB-${ref(g)}`, date: day(g.transacted_at as string, g.timezone ?? undefined), amount: g.amount, fund: fundName.get(String(g.fund_id)) ?? "General" })),
        payouts: newPayouts.map((p) => ({ ref: `GBP-${p.id}`, date: day(p.paid_at as string), status: p.status, amount: p.amount, arrives: p.payout })),
        payoutsNotPaidYet: payouts.filter((p) => !paid(p)).map((p) => ({ id: p.id, status: p.status })),
      };
      if (mode === "status") listed = await accounts();
    } else if (newGifts.length || newPayouts.length) {
      listed = await accounts();
      const have = listed;
      const account = async (name: string, type: "bank" | "income" | "expense", description: string) => {
        const found = have.find((a) => a.account_name.toLowerCase() === name.toLowerCase());
        if (found) return found.account_id;
        const made = await addAccount(name, type, description);
        have.push(made);
        return made.account_id;
      };
      // The bank account payouts land in: the one already in the books if there is exactly one
      // (whatever it is called), else one named for Bank of America, else a new one.
      const bank = async () => {
        const banks = have.filter((a) => a.account_type === "bank" && a.account_id !== clearing);
        const found = banks.find((a) => /bank of america|\bboa\b/i.test(a.account_name)) ?? (banks.length === 1 ? banks[0] : undefined);
        return found?.account_id ?? account(BANK, "bank", "The checking account Givebutter pays out to.");
      };
      const clearing = await account(CLEARING, "bank", "Money Givebutter is holding for us until it is paid out to the bank.");

      let left = BATCH;
      for (const g of newGifts) {
        if (left-- <= 0) break;
        const amount = cents(g.amount as number);
        const fund = fundName.get(String(g.fund_id)) ?? "General";
        const reference = `GB-${ref(g)}`;
        // A journal with this reference means an earlier run filed it but could not note that down.
        let journal = await findJournal(reference);
        if (!journal) {
          const lines: Line[] = [
            { account_id: clearing, debit_or_credit: "debit", amount, description: `Gift ${ref(g)}` },
            { account_id: await account(income(fund), "income", `Gifts to the "${fund}" fund.`), debit_or_credit: "credit", amount, description: `Gift ${ref(g)}` },
          ];
          journal = await addJournal(day(g.transacted_at as string, g.timezone ?? undefined), reference, `Online gift ${ref(g)} to "${fund}", through Givebutter.`, lines);
        }
        const note: Filed = { journal, amount, at: Date.now() };
        await store.put(`${GIFTS}${ref(g)}.json`, JSON.stringify(note), "application/json");
        doneGifts.set(ref(g), note);
        status.gifts++;
      }

      for (const p of newPayouts) {
        if (left-- <= 0) break;
        const members = gifts.filter((g) => g.payout_id != null && String(g.payout_id) === String(p.id));
        // Wait until every gift in the payout has been filed, so the two sides agree.
        if (members.some((g) => !refunded(g) && !doneGifts.has(ref(g)))) continue;
        const inBooks = members.filter((g) => doneGifts.has(ref(g)));
        const gross = cents(inBooks.length ? inBooks.reduce((n, g) => n + (doneGifts.get(ref(g)) as Filed).amount, 0) : (p.amount ?? 0));
        const arrives = cents(p.payout ?? 0);
        const fee = cents(gross - arrives);
        if (arrives <= 0 || fee < 0) {
          status.attention.push(`Payout ${p.id} does not add up (gifts ${gross}, paid out ${arrives}). File it by hand.`);
          continue;
        }
        const reference = `GBP-${p.id}`;
        let journal = await findJournal(reference);
        if (!journal) {
          const lines: Line[] = [
            { account_id: await bank(), debit_or_credit: "debit", amount: arrives, description: `Givebutter payout ${p.id}` },
            ...(fee > 0 ? [{ account_id: await account(FEES, "expense", "Card and payout fees kept by the payment processor."), debit_or_credit: "debit" as const, amount: fee, description: `Fees on payout ${p.id}` }] : []),
            { account_id: clearing, debit_or_credit: "credit", amount: gross, description: `Givebutter payout ${p.id}` },
          ];
          journal = await addJournal(day(p.paid_at as string), reference, `Givebutter payout ${p.id} to the bank${inBooks.length ? `, covering ${inBooks.length} gift${inBooks.length === 1 ? "" : "s"}` : ""}.`, lines);
        }
        const note: Filed = { journal, amount: arrives, at: Date.now() };
        await store.put(`${PAYOUTS}${p.id}.json`, JSON.stringify(note), "application/json");
        donePayouts.set(String(p.id), note);
        status.payouts++;
      }
    }

    status.total = { gifts: doneGifts.size, payouts: donePayouts.size };
    status.waiting = {
      gifts: newGifts.filter((g) => !doneGifts.has(ref(g))).length,
      payouts: newPayouts.filter((p) => !donePayouts.has(String(p.id))).length,
    };
  } catch (error) {
    status.ok = false;
    status.error = error instanceof Error ? error.message : "Something went wrong.";
  }

  if (mode === "run") {
    await store.put(STATUS, JSON.stringify(status), "application/json");
    await store.remove([LOCK]);
  }
  return { ...status, ...(plan ? { plan } : {}), ...(mode === "status" && listed ? { accounts: listed.map((a) => ({ name: a.account_name, type: a.account_type })) } : {}) };
}
