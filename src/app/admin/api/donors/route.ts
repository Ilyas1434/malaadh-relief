import { json, signedIn } from "@/lib/admin/auth";

/**
 * Everyone who has donated, read from Zeffy each time the portal asks. Nothing about
 * donors is stored on this site. Needs a Zeffy API key in the site's settings as
 * ZEFFY_API_KEY (Zeffy dashboard: Settings, Integrations).
 */

const API = "https://api.zeffy.com/api/v1";
const MAX = 1000;

type Address = { line1?: string | null; city?: string | null; state?: string | null; postal_code?: string | null; country?: string | null };
type Payment = {
  id: string;
  created: number;
  amount: number;
  currency: string;
  status: string;
  type?: string;
  refund_status?: string;
  description?: string | null;
  campaign_id?: string | null;
  receipt_url?: string | null;
  payment_method?: { type?: string | null } | null;
  buyer?: { email?: string | null; first_name?: string | null; last_name?: string | null; company_name?: string | null; address?: Address | null } | null;
  recurring?: { is_recurring?: boolean; interval?: string | null; status?: string | null } | null;
};
type Page<T> = { data: T[]; has_more?: boolean; next_cursor?: string | null };

async function zeffy<T>(path: string, key: string): Promise<Page<T>> {
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${key}` }, cache: "no-store" });
  if (!res.ok) throw new Error(String(res.status));
  return (await res.json()) as Page<T>;
}

async function every<T extends { id: string }>(path: string, key: string) {
  const out: T[] = [];
  let after = "";
  for (;;) {
    const page = await zeffy<T>(`${path}?limit=100${after ? `&starting_after=${encodeURIComponent(after)}` : ""}`, key);
    out.push(...page.data);
    const last = page.next_cursor ?? page.data.at(-1)?.id;
    if (!page.has_more || !last || out.length >= MAX) return out;
    after = last;
  }
}

export async function GET(request: Request) {
  if (!signedIn(request)) return json({ error: "Sign in first." }, 401);
  const key = process.env.ZEFFY_API_KEY;
  if (!key) return json({ ready: false, donations: [] });
  try {
    const [payments, campaigns] = await Promise.all([every<Payment>("/payments", key), every<{ id: string; title?: string | null }>("/campaigns", key)]);
    const titles = new Map(campaigns.map((c) => [c.id, c.title ?? ""]));
    const donations = payments
      .sort((a, b) => b.created - a.created)
      .map((p) => {
        const a = p.buyer?.address;
        return {
          id: p.id,
          at: p.created * 1000,
          name: [p.buyer?.first_name, p.buyer?.last_name].filter(Boolean).join(" ") || p.buyer?.company_name || "",
          email: p.buyer?.email ?? "",
          company: p.buyer?.company_name ?? "",
          address: [a?.line1, a?.city, a?.state, a?.postal_code, a?.country].filter(Boolean).join(", "),
          amount: p.amount / 100,
          currency: (p.currency || "usd").toUpperCase(),
          status: p.refund_status && p.refund_status !== "none" ? `refund ${p.refund_status}` : p.status,
          how: p.type === "online" ? (p.payment_method?.type ?? "online") : (p.type ?? ""),
          frequency: p.recurring?.is_recurring ? (p.recurring.interval ?? "recurring") : "one-time",
          campaign: (p.campaign_id && titles.get(p.campaign_id)) || p.description || "",
          receipt: p.receipt_url ?? "",
        };
      });
    return json({ ready: true, donations, capped: payments.length >= MAX });
  } catch (e) {
    const status = e instanceof Error ? e.message : "";
    return json({ ready: true, donations: [], error: status === "401" ? "Zeffy did not accept the API key. Make a new one in Zeffy and update it in the site's settings." : "Could not reach Zeffy just now. Try again in a minute." });
  }
}
