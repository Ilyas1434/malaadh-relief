"use client";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type DetailedHTMLProps, type HTMLAttributes, type ReactNode } from "react";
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
/** Tells the site a QR code was scanned or its visitor pressed donate. Once each per visit, and nothing about the visitor is sent. */
function report(kind: "scan" | "click") {
  const code = store(QR_KEY);
  if (!code || store(`${QR_KEY}-${kind}`) === code) return;
  store(`${QR_KEY}-${kind}`, code);
  fetch("/api/track", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, kind }), keepalive: true }).catch(() => {});
}

const Ctx = createContext<{ show: () => void; anySeen: boolean; report: (id: string, seen: boolean) => void } | null>(null);

/**
 * Online giving. Every donate button on the page opens the same overlay, which holds
 * Givebutter's form, so the donor never leaves the page. What is inside the form (its colour,
 * suggested amounts and funds) is set in the Givebutter dashboard, not here.
 *
 * Givebutter's script loads with the page, not on first press, because it reads the utm_ tags
 * a QR code adds to the address and files them with the donation.
 */
export function GiveProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Which donate buttons are on screen right now. The phone bar hides while any of them is.
  const seen = useRef(new Set<string>());
  const [anySeen, setAnySeen] = useState(true);
  const seeButton = useCallback((id: string, on: boolean) => {
    if (on) seen.current.add(id);
    else seen.current.delete(id);
    setAnySeen(seen.current.size > 0);
  }, []);
  // Measures the form so the placeholder can go once Givebutter has drawn it.
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || loaded || !holder.current) return;
    const ro = new ResizeObserver(([e]) => e.contentRect.height > 120 && setLoaded(true));
    ro.observe(holder.current);
    return () => ro.disconnect();
  }, [open, loaded]);

  // Givebutter's form tells the page when a gift goes through. Give the donor a moment to see
  // the form's own confirmation, then take them to the thank-you page.
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onMessage = (e: MessageEvent) => {
      if (!/^https:\/\/([a-z0-9-]+\.)*givebutter\.com$/.test(e.origin)) return;
      const data = e.data as { givebutter?: unknown; event?: unknown; total?: unknown } | null;
      if (!data || data.givebutter !== true || data.event !== "donation.complete" || timer) return;
      const total = Number(data.total);
      const url = Number.isFinite(total) && total > 0 ? `/donate/thank-you?amount=${total}` : "/donate/thank-you";
      router.prefetch(url);
      timer = setTimeout(() => {
        dialog.current?.close();
        router.push(url);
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

  const show = () => {
    report("click");
    setOpen(true);
    dialog.current?.showModal();
  };

  return (
    <Ctx.Provider value={{ show, anySeen, report: seeButton }}>
      {children}
      <Script src={`https://widgets.givebutter.com/latest.umd.cjs?acct=${givebutter.account}`} strategy="afterInteractive" />
      <dialog
        ref={dialog}
        aria-label={`Donate to ${site.name}`}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-0 h-[100dvh] max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-ink/75 backdrop:backdrop-blur-sm open:flex sm:m-auto sm:h-[min(56rem,calc(100dvh-3rem))] sm:w-[min(30rem,calc(100vw-3rem))]"
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white sm:rounded-3xl sm:shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]">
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
            {/* Mounted on first open and kept, so closing and reopening keeps what the donor typed.
                Givebutter draws its form at most 440px wide, so the holder is that wide and centred. */}
            <div ref={holder} className="relative mx-auto w-full max-w-[464px] p-3">
              {open && <givebutter-giving-form campaign={givebutter.campaign} max-width="100%" />}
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
    </Ctx.Provider>
  );
}

/**
 * The donate button. `main` marks the one at the top of the page, which gets a slow ring
 * to draw the eye. The phone bar below appears when no donate button is on screen.
 */
export function GiveButton({ main = false, className = "" }: { main?: boolean; className?: string }) {
  const ctx = useContext(Ctx);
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
  const ctx = useContext(Ctx);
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
