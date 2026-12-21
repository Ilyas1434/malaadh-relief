import * as store from "@/lib/admin/store";

/**
 * A small client for Zoho Books, where Malaadh Relief keeps its accounts.
 *
 * The settings come from `pnpm zoho:setup`: a Self Client's ID and secret, a long-lived
 * refresh token, the organization's ID, and which Zoho region the account lives in. Zoho
 * hands out one-hour access tokens in exchange for the refresh token, and only a few per ten
 * minutes, so the current one is kept in the private store between requests.
 */

const settings = () => ({
  id: process.env.ZOHO_CLIENT_ID ?? "",
  secret: process.env.ZOHO_CLIENT_SECRET ?? "",
  refresh: process.env.ZOHO_REFRESH_TOKEN ?? "",
  org: process.env.ZOHO_ORG_ID ?? "",
  accounts: process.env.ZOHO_ACCOUNTS_URL ?? "",
  api: process.env.ZOHO_API_URL ?? "",
});

export const connected = () => Object.values(settings()).every(Boolean);

const TOKEN = "books/token.json";
type Held = { token: string; until: number };
let held: Held | null = null;
const fresh = (t: Held | null): t is Held => Boolean(t && t.token && t.until > Date.now() + 60_000);

async function token(renew = false): Promise<string> {
  if (!renew) {
    if (fresh(held)) return held.token;
    try {
      const saved = JSON.parse((await store.get(TOKEN)) ?? "null") as Held | null;
      if (fresh(saved)) {
        held = saved;
        return saved.token;
      }
    } catch {
      // A damaged copy is replaced below.
    }
  }
  const s = settings();
  const res = await fetch(`${s.accounts}/oauth/v2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: s.refresh, client_id: s.id, client_secret: s.secret }),
  });
  const body = (await res.json().catch(() => null)) as { access_token?: string; expires_in?: number; error?: string } | null;
  if (!body?.access_token) throw new Error(`Zoho would not renew access (${body?.error ?? res.status}). Run pnpm zoho:setup again.`);
  held = { token: body.access_token, until: Date.now() + (body.expires_in ?? 3600) * 1000 };
  await store.put(TOKEN, JSON.stringify(held), "application/json");
  return held.token;
}

type Answer = { code?: number; message?: string };

async function call<T>(method: "GET" | "POST", path: string, body?: unknown, retried = false): Promise<T> {
  const s = settings();
  const url = new URL(`${s.api}${path}`);
  url.searchParams.set("organization_id", s.org);
  const res = await fetch(url, {
    method,
    headers: { authorization: `Zoho-oauthtoken ${await token(retried)}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  // Zoho can withdraw a token early. Ask for a new one once.
  if (res.status === 401 && !retried) return call<T>(method, path, body, true);
  const data = (await res.json().catch(() => null)) as (T & Answer) | null;
  if (!res.ok || !data || data.code !== 0) throw new Error(`Zoho Books said: ${data?.message ?? `error ${res.status}`} (${method} ${path.split("?")[0]})`);
  return data;
}

export type Account = { account_id: string; account_name: string; account_type: string; is_active?: boolean };

/** Every account in the books, bank accounts included. */
export async function accounts(): Promise<Account[]> {
  const out: Account[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await call<{ chartofaccounts: Account[]; page_context?: { has_more_page?: boolean } }>("GET", `/chartofaccounts?per_page=200&page=${page}`);
    out.push(...res.chartofaccounts);
    if (!res.page_context?.has_more_page) break;
  }
  return out;
}

/** Adds an account. Bank accounts are made through Zoho's banking side, so they show up under Banking. */
export async function addAccount(name: string, type: "bank" | "income" | "expense", description: string): Promise<Account> {
  if (type === "bank") {
    const res = await call<{ bankaccount: { account_id: string } }>("POST", "/bankaccounts", { account_name: name, account_type: "bank", description });
    return { account_id: res.bankaccount.account_id, account_name: name, account_type: "bank" };
  }
  const res = await call<{ chart_of_account: { account_id: string } }>("POST", "/chartofaccounts", { account_name: name, account_type: type, description });
  return { account_id: res.chart_of_account.account_id, account_name: name, account_type: type };
}

export type Line = { account_id: string; debit_or_credit: "debit" | "credit"; amount: number; description?: string };

/** The journal already filed under this reference, if there is one. Guards against filing a gift twice. */
export async function findJournal(reference: string): Promise<string | null> {
  const res = await call<{ journals: { journal_id: string; reference_number?: string }[] }>("GET", `/journals?reference_number=${encodeURIComponent(reference)}`);
  return res.journals.find((j) => j.reference_number === reference)?.journal_id ?? null;
}

/** Files one journal: money in on some lines, the same total out on others. */
export async function addJournal(date: string, reference: string, notes: string, lines: Line[]): Promise<string> {
  const res = await call<{ journal: { journal_id: string } }>("POST", "/journals", { journal_date: date, reference_number: reference, notes, line_items: lines });
  return res.journal.journal_id;
}
