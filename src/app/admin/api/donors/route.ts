import { json, signedIn } from "@/lib/admin/auth";

/**
 * Everyone who has donated, read from Givebutter each time the portal asks. Nothing about
 * donors is stored on this site. Needs a Givebutter API key in the site's settings as
 * GIVEBUTTER_API_KEY (Givebutter dashboard: Settings, Integrations, API). `pnpm givebutter:setup` adds it.
 */

const API = "https://api.givebutter.com/v1";
const MAX = 1000;

type Page<T> = { data: T[]; links?: { next?: string | null }; meta?: { current_page?: number; last_page?: number } };
type Transaction = {
  id: string | number;
  campaign_code?: string | null;
  campaign_title?: string | null;
  fund_id?: string | number | null;
  fund_code?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  company_name?: string | null;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: unknown;
  status?: string | null;
  payment_method?: string | null;
  method?: string | null;
  amount?: number | null;
  fee?: number | null;
  fee_covered?: number | null;
  donated?: number | null;
  currency?: string | null;
  transacted_at?: string | null;
  created_at?: string | null;
  is_recurring?: boolean | string | null;
  utm_parameters?: unknown;
  custom_fields?: { title?: string | null; value?: string | null }[] | null;
  transactions?: { refunded?: unknown; refunded_at?: string | null }[] | null;
};
type Fund = { id: string | number | null; code: string | null; name: string };

async function givebutter<T>(path: string, key: string): Promise<Page<T>> {
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${key}`, accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as Page<T>;
}

async function every<T>(path: string, key: string) {
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const res = await givebutter<T>(`${path}${sep}per_page=100&page=${page}`, key);
    out.push(...res.data);
    const last = res.meta?.last_page ?? page;
    if (!res.data.length || page >= last || out.length >= MAX) return out;
  }
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/** Givebutter sends the address as text or as an object, depending on the record. */
function address(v: unknown) {
  if (!v || typeof v !== "object") return text(v);
  const a = v as Record<string, unknown>;
  return [a.address_1 ?? a.line1, a.address_2 ?? a.line2, a.city, a.state, a.zipcode ?? a.postal_code, a.country].map(text).filter(Boolean).join(", ");
}

/** The utm_ tags the donor arrived with. Givebutter sends them as an object, JSON text, or a query string. */
function utm(v: unknown): Record<string, string> {
  let o: unknown = v;
  if (typeof v === "string") {
    try {
      o = JSON.parse(v);
    } catch {
      return Object.fromEntries(new URLSearchParams(v));
    }
  }
  if (!o || typeof o !== "object") return {};
  return Object.fromEntries(Object.entries(o as Record<string, unknown>).map(([k, x]) => [k.replace(/^utm_/, ""), text(x)]));
}

export async function GET(request: Request) {
  if (!signedIn(request)) return json({ error: "Sign in first." }, 401);
  const key = process.env.GIVEBUTTER_API_KEY;
  if (!key) return json({ ready: false, donations: [] });
  try {
    const [rows, funds] = await Promise.all([every<Transaction>("/transactions?sortByDesc=transacted_at", key), every<Fund>("/funds", key)]);
    const fundNames = new Map<string, string>();
    for (const f of funds) {
      if (f.id != null) fundNames.set(String(f.id), f.name);
      if (f.code) fundNames.set(f.code, f.name);
    }
    const donations = rows
      .map((t) => {
        const tags = utm(t.utm_parameters);
        const refunded = t.transactions?.some((x) => x.refunded_at || (x.refunded && x.refunded !== "false"));
        const recurring = t.is_recurring === true || t.is_recurring === "true" || t.is_recurring === "1";
        return {
          id: String(t.id),
          at: Date.parse(t.transacted_at || t.created_at || "") || 0,
          name: [t.first_name, t.last_name].map(text).filter(Boolean).join(" ") || text(t.company_name) || text(t.company),
          email: text(t.email),
          phone: text(t.phone),
          company: text(t.company_name) || text(t.company),
          address: address(t.address),
          amount: Number(t.amount) || 0,
          fee: Number(t.fee) || 0,
          currency: (text(t.currency) || "usd").toUpperCase(),
          status: refunded ? "refunded" : text(t.status) || "unknown",
          how: text(t.payment_method) || text(t.method),
          frequency: recurring ? "recurring" : "one-time",
          campaign: text(t.campaign_title) || text(t.campaign_code),
          fund: (t.fund_id != null && fundNames.get(String(t.fund_id))) || (t.fund_code && fundNames.get(t.fund_code)) || text(t.fund_code),
          // The QR code the donor scanned, from the tags /q/<code> adds.
          qr: tags.source === "qr" ? tags.campaign ?? "" : "",
          notes: (t.custom_fields ?? []).filter((f) => text(f.value)).map((f) => `${text(f.title)}: ${text(f.value)}`).join("\n"),
        };
      })
      .sort((a, b) => b.at - a.at);
    return json({ ready: true, donations, capped: rows.length >= MAX });
  } catch (e) {
    const status = e instanceof Error ? e.message : "";
    return json({
      ready: true,
      donations: [],
      error:
        status === "401"
          ? "Givebutter did not accept the API key. Make a new one in Givebutter and run pnpm givebutter:setup again."
          : "Could not reach Givebutter just now. Try again in a minute.",
    });
  }
}
