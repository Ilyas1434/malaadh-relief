"use client";
import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { ArrowsClockwiseIcon, DownloadSimpleIcon, PlusIcon, TrashIcon, WarningIcon } from "@phosphor-icons/react/dist/ssr";

type CodeStats = { code: string; label: string; created: number; scans: number; clicks: number; lastScan: number | null };
type Funnel = { opened: number; paying: number; gave: number; since: number | null };
type Donation = {
  id: string;
  at: number;
  name: string;
  email: string;
  company: string;
  address: string;
  amount: number;
  currency: string;
  status: string;
  how: string;
  frequency: string;
  campaign: string;
  phone: string;
  fee: number;
  fund: string;
  qr: string;
  notes: string;
};
type Donors = { ready: boolean; donations: Donation[]; error?: string; capped?: boolean };
type BooksStatus = {
  at: number;
  ok: boolean;
  waiting: { gifts: number; payouts: number };
  total: { gifts: number; payouts: number };
  attention: string[];
  error?: string;
};

// Givebutter's word for a completed payment, plus spellings it may use. Refunds and failures are left out of totals.
const isPaid = (d: Donation) => ["succeeded", "completed", "paid"].includes(d.status.toLowerCase());

const SITE = "https://malaadh.org";
const link = (code: string) => `${SITE}/q/${code}`;
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
const dayTime = (ms: number) => new Date(ms).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const money = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
};
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");
const send = (method: string, body: unknown) => fetch("/admin/api/qr", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const save = (href: string, name: string) => {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
};
const pill =
  "inline-flex h-10 items-center gap-1.5 rounded-full border border-bark/25 px-4 text-sm font-semibold transition-[background-color,opacity,transform] duration-150 hover:bg-espresso/6 active:scale-[0.97] disabled:opacity-40";
const field =
  "h-12 w-full rounded-xl border border-bark/25 bg-bone px-4 text-base text-espresso outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-bark/45 focus:border-espresso focus:ring-2 focus:ring-clay/40";

/** QR codes with their scan numbers and what they raised, then everyone who has donated. */
export function AdminGiving() {
  const [data, setData] = useState<Donors | null>(null);
  const load = useCallback(async () => {
    const res = await fetch("/admin/api/donors", { cache: "no-store" });
    setData(res.ok ? await res.json() : { ready: true, donations: [], error: "Could not load donations. Reload the page." });
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of data from the server
    void load();
  }, [load]);

  // What each QR code raised: donations that arrived through /q/<code>.
  const gifts = new Map<string, { count: number; amount: number }>();
  for (const d of data?.donations ?? []) {
    if (!d.qr || !isPaid(d)) continue;
    const g = gifts.get(d.qr) ?? { count: 0, amount: 0 };
    gifts.set(d.qr, { count: g.count + 1, amount: g.amount + d.amount });
  }

  return (
    <>
      <QrCodes gifts={data?.ready ? gifts : null} />
      <DonorList data={data} load={load} />
      <Books />
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-bone px-4 py-3 ring-1 ring-bark/10">
      <p className="display text-4xl leading-none tabular-nums">{value}</p>
      <p className="mt-1 text-xs font-semibold text-bark">{label}</p>
    </div>
  );
}

/** Whether online gifts and payouts have reached the accounts in Zoho Books. */
function Books() {
  const [data, setData] = useState<{ ready: boolean; status: BooksStatus | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const ask = useCallback(async (method: "GET" | "POST") => {
    const res = await fetch("/admin/api/books", { method, cache: "no-store" });
    setFailed(!res.ok);
    if (res.ok) setData(await res.json());
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of data from the server
    void ask("GET");
  }, [ask]);
  const syncNow = async () => {
    setBusy(true);
    await ask("POST");
    setBusy(false);
  };

  const status = data?.status ?? null;
  const waiting = status ? status.waiting.gifts + status.waiting.payouts : 0;
  const problems = [...(status?.error ? [status.error] : []), ...(status?.attention ?? []), ...(failed ? ["Could not reach the site. Reload the page."] : [])];

  return (
    <section className="mt-10 rounded-3xl bg-sand-light p-6 ring-1 ring-bark/10 md:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="display text-4xl">Books</h2>
          <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-bark">
            Each online gift is filed in Zoho Books under its fund. Each payout is filed as money moving from Givebutter to the bank, with the fees
            Givebutter kept. This happens on its own when a gift arrives and once a day. Donor names are not sent to the books.
          </p>
        </div>
        {data?.ready && (
          <button type="button" onClick={syncNow} disabled={busy} className="btn btn-primary h-12 shrink-0 disabled:opacity-40">
            <ArrowsClockwiseIcon size={18} weight="bold" className={busy ? "animate-spin" : ""} /> {busy ? "Syncing" : "Sync now"}
          </button>
        )}
      </div>
      {data === null && !failed ? (
        <div aria-hidden className="mt-6 h-20 animate-pulse rounded-2xl bg-bone" />
      ) : data && !data.ready ? (
        <p className="mt-6 rounded-2xl border border-dashed border-bark/25 p-6 text-center text-sm text-bark">
          Zoho Books is not connected. Whoever looks after the site runs <code className="font-semibold">pnpm zoho:setup</code> once.
        </p>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Figure label="Gifts in the books" value={status ? String(status.total.gifts) : "–"} />
            <Figure label="Payouts in the books" value={status ? String(status.total.payouts) : "–"} />
            <Figure label="Waiting to be filed" value={status ? String(waiting) : "–"} />
          </div>
          <p className="mt-4 text-sm text-bark">{status ? `Last checked ${dayTime(status.at)}.` : "Not checked yet. Press Sync now."}</p>
        </>
      )}
      {problems.map((p) => (
        <p key={p} className="mt-3 flex items-start gap-2 text-sm font-semibold text-[#9a2f1f]">
          <WarningIcon size={18} weight="bold" className="mt-0.5 shrink-0" /> {p}
        </p>
      ))}
    </section>
  );
}

type Gifts = Map<string, { count: number; amount: number }> | null;

function QrCodes({ gifts }: { gifts: Gifts }) {
  const [codes, setCodes] = useState<CodeStats[] | null>(null);
  const [funnel, setFunnel] = useState<Funnel | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/admin/api/qr", { cache: "no-store" });
    if (res.ok) {
      const got = (await res.json()) as { codes: CodeStats[]; funnel: Funnel };
      setCodes(got.codes);
      setFunnel(got.funnel);
    } else setError("Could not load the QR codes. Reload the page.");
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of data from the server
    void load();
  }, [load]);

  const add = async () => {
    setBusy(true);
    setError("");
    const res = await send("POST", { label });
    if (res.ok) setLabel("");
    else setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Could not make the QR code.");
    await load();
    setBusy(false);
  };
  const drop = async (c: CodeStats) => {
    if (!window.confirm(`Delete "${c.label}" and its numbers? Printed copies will still open the donate page, but will no longer be counted.`)) return;
    setBusy(true);
    await send("DELETE", { code: c.code });
    await load();
    setBusy(false);
  };

  const scans = codes?.reduce((n, c) => n + c.scans, 0) ?? 0;
  const clicks = codes?.reduce((n, c) => n + c.clicks, 0) ?? 0;
  const raised = gifts ? [...gifts.values()].reduce((n, g) => n + g.amount, 0) : null;

  return (
    <>
    <section className="mt-10 rounded-3xl bg-sand-light p-6 ring-1 ring-bark/10 md:p-8">
      <h2 className="display text-4xl">Donate form</h2>
      <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-bark">
        How far visitors get after opening the donate form, from any page or QR code. Each visit is counted once per step, and nothing about the
        person is recorded. {funnel?.since ? `Counted since ${day(funnel.since)}.` : "Counting starts with the next visitor who opens the form."}
      </p>
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Figure label="Opened the form" value={funnel ? String(funnel.opened) : "–"} />
        <Figure label={`Chose an amount and reached payment (${funnel ? percent(funnel.paying, funnel.opened) : "–"})`} value={funnel ? String(funnel.paying) : "–"} />
        <Figure label={`Gave (${funnel ? percent(funnel.gave, funnel.opened) : "–"})`} value={funnel ? String(funnel.gave) : "–"} />
      </div>
    </section>
    <section className="mt-10 rounded-3xl bg-sand-light p-6 ring-1 ring-bark/10 md:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="display text-4xl">QR codes</h2>
          <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-bark">
            Make one for each event or flyer. A scan is counted when someone opens the donate page from the code, and a press when they then open
            the donate form. Nothing about the person is recorded. Donations made after a scan are matched to the code by Givebutter.
          </p>
        </div>
        <button type="button" onClick={load} aria-label="Refresh the numbers" className="grid size-10 shrink-0 place-items-center rounded-full border border-bark/25 transition-[background-color,transform] duration-150 hover:bg-espresso/6 active:scale-95">
          <ArrowsClockwiseIcon size={18} weight="bold" />
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Figure label="Scans" value={String(scans)} />
        <Figure label="Opened the donate form" value={String(clicks)} />
        <Figure label="Of scans, opened it" value={percent(clicks, scans)} />
        <Figure label="Given after a scan" value={raised === null ? "–" : money(raised, "USD")} />
      </div>

      <form
        className="mt-6 flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label className="flex-1">
          <span className="sr-only">Name for a new QR code</span>
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="Name it, for example: Jummah table, Dec 5" className={field} />
        </label>
        <button type="submit" disabled={busy || !label.trim()} className="btn btn-primary h-12 shrink-0 disabled:opacity-40">
          <PlusIcon size={18} weight="bold" /> Make QR code
        </button>
      </form>
      {error && (
        <p className="mt-3 flex items-start gap-2 text-sm font-semibold text-[#9a2f1f]">
          <WarningIcon size={18} weight="bold" className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {codes === null ? (
        <div aria-hidden className="mt-6 h-28 animate-pulse rounded-2xl bg-bone" />
      ) : codes.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-bark/25 p-6 text-center text-sm text-bark">No QR codes yet. Name one above to make the first.</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {codes.map((c) => (
            <QrRow key={c.code} c={c} gave={gifts ? (gifts.get(c.code) ?? { count: 0, amount: 0 }) : null} busy={busy} onDelete={() => drop(c)} />
          ))}
        </ul>
      )}
    </section>
    </>
  );
}

function QrRow({ c, gave, busy, onDelete }: { c: CodeStats; gave: { count: number; amount: number } | null; busy: boolean; onDelete: () => void }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(link(c.code), { type: "svg", margin: 2, errorCorrectionLevel: "M", color: { dark: "#2b1d14", light: "#ffffff" } }).then(setSvg, () => {});
  }, [c.code]);
  const name = `malaadh-qr-${c.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || c.code}`;
  const png = async () => save(await QRCode.toDataURL(link(c.code), { width: 1600, margin: 2, errorCorrectionLevel: "M", color: { dark: "#2b1d14", light: "#ffffff" } }), `${name}.png`);
  const vector = () => save(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, `${name}.svg`);

  return (
    <li className="flex flex-col gap-4 rounded-2xl bg-bone p-4 ring-1 ring-bark/10 sm:flex-row sm:items-start">
      <div className="size-28 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-bark/10 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="min-w-0 flex-1">
        <p className="display truncate text-2xl">{c.label}</p>
        <p className="mt-0.5 truncate text-xs text-bark">
          {link(c.code).replace("https://", "")} · made {day(c.created)}
        </p>
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div>
            <dt className="inline text-bark">Scans </dt>
            <dd className="inline font-bold tabular-nums">{c.scans}</dd>
          </div>
          <div>
            <dt className="inline text-bark">Opened the form </dt>
            <dd className="inline font-bold tabular-nums">
              {c.clicks} ({percent(c.clicks, c.scans)})
            </dd>
          </div>
          {gave && (
            <div>
              <dt className="inline text-bark">Gave </dt>
              <dd className="inline font-bold tabular-nums">
                {gave.count} · {money(gave.amount, "USD")}
              </dd>
            </div>
          )}
          <div>
            <dt className="inline text-bark">Last scan </dt>
            <dd className="inline font-bold">{c.lastScan ? dayTime(c.lastScan) : "none yet"}</dd>
          </div>
        </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={png} className={pill}>
          <DownloadSimpleIcon size={16} weight="bold" /> PNG
        </button>
        <button type="button" onClick={vector} disabled={!svg} className={pill}>
          <DownloadSimpleIcon size={16} weight="bold" /> SVG
        </button>
        <button type="button" onClick={onDelete} disabled={busy} aria-label={`Delete ${c.label}`} className={`${pill} px-3`}>
          <TrashIcon size={16} weight="bold" />
        </button>
      </div>
      </div>
    </li>
  );
}

function DonorList({ data, load }: { data: Donors | null; load: () => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const shown = (data?.donations ?? []).filter((d) => !q || [d.name, d.email, d.campaign, d.company, d.fund, d.qr].some((v) => v.toLowerCase().includes(q)));
  const paid = shown.filter(isPaid);
  const totals = new Map<string, number>();
  for (const d of paid) totals.set(d.currency, (totals.get(d.currency) ?? 0) + d.amount);
  const donors = new Set(paid.map((d) => d.email || d.name)).size;

  const csv = () => {
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      ["Date", "Name", "Email", "Phone", "Amount", "Fee", "Currency", "Frequency", "Campaign", "Fund", "QR code", "Status", "Paid by", "Company", "Address", "Answers"],
      ...shown.map((d) => [
        new Date(d.at).toISOString(),
        d.name,
        d.email,
        d.phone,
        d.amount.toFixed(2),
        d.fee.toFixed(2),
        d.currency,
        d.frequency,
        d.campaign,
        d.fund,
        d.qr,
        d.status,
        d.how,
        d.company,
        d.address,
        d.notes,
      ]),
    ];
    save(`data:text/csv;charset=utf-8,${encodeURIComponent(rows.map((r) => r.map(cell).join(",")).join("\n"))}`, `malaadh-donations-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  return (
    <section className="mt-10 rounded-3xl bg-sand-light p-6 ring-1 ring-bark/10 md:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="display text-4xl">Donations</h2>
          <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-bark">Read from Givebutter each time this page opens. Nothing about donors is kept on this site.</p>
        </div>
        <button type="button" onClick={load} aria-label="Refresh donations" className="grid size-10 shrink-0 place-items-center rounded-full border border-bark/25 transition-[background-color,transform] duration-150 hover:bg-espresso/6 active:scale-95">
          <ArrowsClockwiseIcon size={18} weight="bold" />
        </button>
      </div>

      {data === null ? (
        <div aria-hidden className="mt-6 h-40 animate-pulse rounded-2xl bg-bone" />
      ) : !data.ready ? (
        <p className="mt-6 flex items-start gap-2 rounded-2xl bg-bone p-5 text-sm leading-relaxed ring-1 ring-bark/10">
          <WarningIcon size={18} weight="bold" className="mt-0.5 shrink-0 text-clay" />
          <span>
            Donations are not connected yet. In Givebutter, open Settings, then Integrations, and create an API key. Then run{" "}
            <code className="font-semibold">pnpm givebutter:setup</code> on the computer that manages the site and paste the key when asked.
          </span>
        </p>
      ) : (
        <>
          {data.error && (
            <p className="mt-4 flex items-start gap-2 text-sm font-semibold text-[#9a2f1f]">
              <WarningIcon size={18} weight="bold" className="mt-0.5 shrink-0" /> {data.error}
            </p>
          )}
          <div className="mt-6 grid grid-cols-3 gap-3">
            <Figure label="Raised" value={totals.size ? [...totals].map(([c, n]) => money(n, c)).join(" + ") : money(0, "USD")} />
            <Figure label="Donations" value={String(paid.length)} />
            <Figure label="Donors" value={String(donors)} />
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <label className="flex-1">
              <span className="sr-only">Search donations</span>
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, email, fund or QR code" className={field} />
            </label>
            <button type="button" onClick={csv} disabled={!shown.length} className={`${pill} h-12 shrink-0`}>
              <DownloadSimpleIcon size={16} weight="bold" /> Download spreadsheet
            </button>
          </div>
          {data.capped && <p className="mt-3 text-xs text-bark">Showing the most recent 1,000 donations.</p>}

          {shown.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-bark/25 p-6 text-center text-sm text-bark">
              {data.donations.length ? "No donations match that search." : "No donations yet. They will appear here as they come in."}
            </p>
          ) : (
            <ul className="mt-6 divide-y divide-bark/15 border-y border-bark/15">
              {shown.map((d) => {
                const on = open === d.id;
                return (
                  <li key={d.id}>
                    <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : d.id)} className="flex w-full items-center gap-4 py-3 text-left transition-colors duration-150 hover:bg-espresso/[0.03]">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{d.name || "No name given"}</span>
                        <span className="block truncate text-sm text-bark">{d.email || "No email"}</span>
                      </span>
                      <span className="hidden min-w-0 flex-1 truncate text-sm text-bark md:block">{d.fund || d.campaign}</span>
                      <span className="shrink-0 text-right">
                        <span className="display block text-2xl leading-none tabular-nums">{money(d.amount, d.currency)}</span>
                        <span className="block text-xs text-bark">
                          {day(d.at)}
                          {!isPaid(d) && ` · ${d.status}`}
                        </span>
                      </span>
                    </button>
                    {on && (
                      <dl className="grid gap-x-6 gap-y-2 pb-4 text-sm sm:grid-cols-2">
                        {(
                          [
                            ["When", dayTime(d.at)],
                            ["Campaign", d.campaign],
                            ["Fund", d.fund],
                            ["QR code", d.qr],
                            ["Frequency", d.frequency],
                            ["Status", d.status],
                            ["Paid by", d.how],
                            ["Fee", d.fee ? money(d.fee, d.currency) : ""],
                            ["Phone", d.phone],
                            ["Company", d.company],
                            ["Address", d.address],
                            ["Answers", d.notes],
                          ] as const
                        )
                          .filter(([, v]) => v)
                          .map(([k, v]) => (
                            <div key={k}>
                              <dt className="text-xs font-bold tracking-[0.1em] text-clay uppercase">{k}</dt>
                              <dd className="break-words whitespace-pre-line">{v}</dd>
                            </div>
                          ))}
                      </dl>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
