"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type DetailedHTMLProps, type HTMLAttributes, type ReactNode } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { HandHeartIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { donate, givebutter, site } from "@/lib/content";

// Givebutter's widget library defines this element. It draws the campaign's donation form.
declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "givebutter-giving-form": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { campaign: string; "max-width"?: string };
    }
  }
}

// Which QR code brought this visitor, if any. Kept for the browser tab's lifetime only.
const QR_KEY = "malaadh-qr";
const store = (key: string, value?: string) => {
  try {
    if (value !== undefined) sessionStorage.setItem(key, value);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

/** A step on the way to a gift: a QR scan, opening the form, reaching payment, giving. */
type Step = "scan" | "click" | "pay" | "gift";
/**
 * Tells the site a visitor reached a step. Once each per visit, and nothing about the visitor
 * is sent: only the step, and the QR code that brought them if there was one.
 */
function report(kind: Step, once: string = kind) {
  const code = store(QR_KEY) ?? "";
  if (kind === "scan" && !code) return;
  const seen = `malaadh-step-${once}`;
  if (store(seen) === (code || "site")) return;
  store(seen, code || "site");
  fetch("/api/track", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, kind }), keepalive: true }).catch(() => {});
}

// What Givebutter's form calls the steps it reports to the page. It sends "started" and "paying"
// together, when the donor has chosen an amount and pressed Continue, so both count as one step.
const STEPS: Record<string, Step> = { "donation.started": "pay", "donation.paying": "pay", "donation.complete": "gift" };

const Ctx = createContext<{ show: () => void; arm: () => void; anySeen: boolean; report: (id: string, seen: boolean) => void } | null>(null);

/** For anything that opens the donate form. Having one on the page is what loads the form. */
function useGive() {
  const ctx = useContext(Ctx);
  const arm = ctx?.arm;
  useEffect(() => arm?.(), [arm]);
  return ctx;
}

/**
 * Online giving. It wraps the whole site, so every donate button on every page opens the same
 * overlay, which holds Givebutter's form, and the donor never leaves the page they are on.
 * What is inside the form (its colour, suggested amounts and funds) is set in the Givebutter
 * dashboard, not here.
 *
 * Nothing of Givebutter's loads on a page with no donate button (the admin portal). On a page
 * with one, the script loads straight away, because it reads the utm_ tags a QR code adds to
 * the address and files them with the donation, and the form itself loads once the page has
 * settled, so it is already drawn when the donor opens it.
 */
export function GiveProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Bumped after a gift, so the next donor on this device starts from an empty form.
  const [round, setRound] = useState(0);
  const arm = useCallback(() => setArmed(true), []);

  // Which donate buttons are on screen right now. The phone bar hides while any of them is.
  const seen = useRef(new Set<string>());
  const [anySeen, setAnySeen] = useState(true);
  const seeButton = useCallback((id: string, on: boolean) => {
    if (on) seen.current.add(id);
    else seen.current.delete(id);
    setAnySeen(seen.current.size > 0);
  }, []);

  // Load the form ahead of the first press, once the page itself has finished loading and the
  // browser is idle. Skipped for visitors who asked their browser to save data.
  useEffect(() => {
    if (!armed || mounted) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    let idle = 0;
    let timer = 0;
    const start = () => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(() => setMounted(true), { timeout: 4000 });
      else timer = window.setTimeout(() => setMounted(true), 1500);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, [armed, mounted]);

  // Measures the form so the placeholder can go once Givebutter has drawn it.
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mounted || loaded || !holder.current) return;
    const ro = new ResizeObserver(([e]) => e.contentRect.height > 120 && setLoaded(true));
    ro.observe(holder.current);
    return () => ro.disconnect();
  }, [mounted, loaded, round]);

  // Givebutter's form tells the page as the donor moves through it. Each step is counted, and
  // when the gift goes through the donor gets a moment to see the form's own confirmation
  // before the thank-you page opens.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMessage = (e: MessageEvent) => {
      if (!/^https:\/\/([a-z0-9-]+\.)*givebutter\.com$/.test(e.origin)) return;
      const data = e.data as { givebutter?: unknown; event?: unknown; total?: unknown; transactionId?: unknown } | null;
      const step = data && data.givebutter === true && typeof data.event === "string" ? STEPS[data.event] : undefined;
      if (!step) return;
      if (step !== "gift") return report(step);
      if (timer) return;
      report("gift", `gift-${typeof data?.transactionId === "string" ? data.transactionId : Date.now()}`);
      const total = Number(data?.total);
      const url = Number.isFinite(total) && total > 0 ? `/donate/thank-you?amount=${total}` : "/donate/thank-you";
      router.prefetch(url);
      timer = setTimeout(() => {
        timer = undefined;
        dialog.current?.close();
        router.push(url);
        setLoaded(false);
        setRound((n) => n + 1);
      }, 1500);
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
  }, [router]);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("q");
    if (code && /^[a-z0-9]{6}$/.test(code)) store(QR_KEY, code);
    report("scan");
  }, []);

  const show = useCallback(() => {
    report("click");
    setArmed(true);
    setMounted(true);
    // Wait a frame when the overlay is only now being added to the page.
    if (dialog.current) dialog.current.showModal();
    else requestAnimationFrame(() => dialog.current?.showModal());
  }, []);

  return (
    <Ctx.Provider value={{ show, arm, anySeen, report: seeButton }}>
      {children}
      {armed && (
        <>
          <Script src={`https://widgets.givebutter.com/latest.umd.cjs?acct=${givebutter.account}`} strategy="afterInteractive" />
          {/* Kept laid out while closed (see .give-dialog in globals.css), so the form loads at
              its real size and the overlay can ease in and out. A press on the dark surround closes it. */}
          <dialog
            ref={dialog}
            aria-label={`Donate to ${site.name}`}
            onClick={(e) => e.target === dialog.current && dialog.current?.close()}
            className="give-dialog fixed inset-0 z-50 m-0 flex h-[100dvh] max-h-none w-full max-w-none items-end justify-center border-0 bg-ink/75 p-0 backdrop:bg-transparent sm:items-center sm:p-6 sm:backdrop-blur-sm"
          >
            <div className="give-card flex h-full w-full flex-col overflow-hidden bg-white sm:h-[min(56rem,100%)] sm:w-[min(30rem,100%)] sm:rounded-3xl sm:shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]">
              <div className="flex items-center justify-between gap-4 bg-espresso px-5 py-3 text-sand-light">
                <p className="display text-2xl">Donate to {site.name}</p>
                <button
                  type="button"
                  onClick={() => dialog.current?.close()}
                  aria-label="Close"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-sand/10 transition-[background-color,transform] duration-150 hover:bg-sand/20 active:scale-95"
                >
                  <XIcon size={18} weight="bold" />
                </button>
              </div>
              <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {!loaded && (
                  <div aria-hidden className="absolute inset-0 animate-pulse space-y-4 p-6">
                    <div className="h-12 rounded-xl bg-espresso/8" />
                    <div className="grid grid-cols-2 gap-2">
                      <div className="h-11 rounded-lg bg-espresso/8" />
                      <div className="h-11 rounded-lg bg-espresso/8" />
                      <div className="h-11 rounded-lg bg-espresso/8" />
                      <div className="h-11 rounded-lg bg-espresso/8" />
                    </div>
                    <div className="h-12 rounded-lg bg-espresso/12" />
                  </div>
                )}
                {/* Kept once loaded, so closing and reopening keeps what the donor typed.
                    Givebutter draws its form at most 440px wide, so the holder is that wide and centred. */}
                <div ref={holder} className="relative mx-auto w-full max-w-[464px] p-3">
                  {mounted && <givebutter-giving-form key={round} campaign={givebutter.campaign} max-width="100%" />}
                </div>
              </div>
              <p className="border-t border-espresso/10 px-5 py-3 text-center text-xs text-bark">
                Trouble with the form?{" "}
                <a href={givebutter.page} target="_blank" rel="noreferrer" className="font-semibold text-espresso underline underline-offset-2">
                  Open it in a new tab
                </a>
              </p>
            </div>
          </dialog>
        </>
      )}
    </Ctx.Provider>
  );
}

/**
 * A link to the donate page that opens the donate form in place instead. It stays a real link,
 * so opening it in a new tab, or pressing it before the page's scripts have loaded, still works.
 */
export function DonateLink({ className = "", children = "Donate" }: { className?: string; children?: ReactNode }) {
  const give = useGive();
  return (
    <Link
      href="/donate"
      className={className}
      onClick={(e) => {
        if (!give || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        give.show();
      }}
    >
      {children}
    </Link>
  );
}

/**
 * The donate button. `main` marks the one at the top of the page, which gets a slow ring
 * to draw the eye. The phone bar below appears when no donate button is on screen.
 */
export function GiveButton({ main = false, className = "" }: { main?: boolean; className?: string }) {
  const ctx = useGive();
  const ref = useRef<HTMLButtonElement>(null);
  const id = useId();
  const report = ctx?.report;

  useEffect(() => {
    if (!ref.current || !report) return;
    const io = new IntersectionObserver(([e]) => report(id, e.isIntersecting));
    io.observe(ref.current);
    return () => {
      io.disconnect();
      report(id, false);
    };
  }, [id, report]);

  return (
    <span className={`relative inline-flex ${className}`}>
      {main && (
        <span
          aria-hidden
          className="absolute inset-0 animate-[ping_2.6s_cubic-bezier(0,0,0.2,1)_infinite] rounded-full bg-sand/20 motion-reduce:hidden"
        />
      )}
      <button
        ref={ref}
        type="button"
        onClick={ctx?.show}
        className="btn btn-on-dark relative h-16 w-full gap-3 px-10 text-lg shadow-[0_18px_50px_-18px_rgba(239,220,196,0.55)] active:scale-[0.97]"
      >
        <HandHeartIcon size={24} weight="fill" />
        {donate.giveButton}
      </button>
    </span>
  );
}

/** On a phone, a donate bar that stays at the bottom whenever the main button is off screen. */
export function GiveBar() {
  const ctx = useGive();
  const hidden = ctx?.anySeen ?? true;
  return (
    <div
      inert={hidden}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-sand/15 bg-espresso/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] md:hidden ${
        hidden ? "translate-y-full" : "translate-y-0"
      }`}
    >
      <button type="button" onClick={ctx?.show} className="btn btn-on-dark h-13 w-full gap-2 text-base active:scale-[0.97]">
        <HandHeartIcon size={20} weight="fill" />
        {donate.giveButton}
      </button>
    </div>
  );
}
