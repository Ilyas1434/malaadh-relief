"use client";
import { useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { BowlFoodIcon, FirstAidKitIcon, HandHeartIcon, HeartIcon, LockSimpleIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { donate, site, zeffyForm } from "@/lib/content";

type Freq = "once" | "monthly";

/** Zeffy serves an embeddable copy of each form at /embed/<kind>/<name>. */
function zeffyEmbed(link: string) {
  try {
    const u = new URL(link);
    if (!/(^|\.)zeffy\.com$/.test(u.hostname)) return null;
    const parts = u.pathname.split("/").filter(Boolean);
    const at = parts.findIndex((x) => x === "donation-form" || x === "embed");
    if (at < 0) return null;
    const rest = parts[at] === "embed" ? parts.slice(at + 1) : parts.slice(at);
    return `https://www.zeffy.com/embed/${rest.join("/")}`;
  } catch {
    return null;
  }
}

/** The donate card: Zeffy's form when a link is set in content.ts, the pledge form until then. */
export function DonateForm() {
  const embed = zeffyForm ? zeffyEmbed(zeffyForm) : null;
  return embed ? <ZeffyForm embed={embed} /> : <PledgeForm />;
}

const giveIcons = [BowlFoodIcon, FirstAidKitIcon, HeartIcon];
// The background of the Zeffy form, so the overlay around it reads as one surface.
const ZEFFY_BG = "#61250d";

/**
 * Online giving. The card is ours; the checkout is Zeffy's form, opened in an overlay so
 * the donor never leaves the page. What is inside the form (its colour, logo and suggested
 * amounts) is set in the Zeffy dashboard, not here.
 */
function ZeffyForm({ embed }: { embed: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const show = () => {
    setOpen(true);
    dialog.current?.showModal();
  };

  return (
    <div className="rounded-3xl bg-bone p-6 text-espresso shadow-[0_30px_80px_-30px_rgba(23,18,16,0.6)] ring-1 ring-espresso/10 md:p-8">
      <p className="text-xs font-bold tracking-[0.14em] text-bark/70 uppercase">{donate.coversLabel}</p>
      <ul className="mt-3 divide-y divide-espresso/10 border-y border-espresso/10">
        {donate.gives.map((g, i) => {
          const Icon = giveIcons[i];
          return (
            <li key={g.title} className="flex items-start gap-4 py-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-espresso text-sand-light">
                <Icon size={22} weight="regular" />
              </span>
              <span className="min-w-0">
                <span className="display block text-2xl leading-none">{g.title}</span>
                <span className="mt-1.5 block text-sm leading-relaxed text-bark">{g.body}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 text-center text-sm font-semibold text-bark">{donate.amountsNote}</p>

      <button type="button" onClick={show} className="btn btn-primary mt-3 h-14 w-full text-base">
        <HandHeartIcon size={20} weight="fill" />
        Donate now
      </button>
      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-bark/80">
        <LockSimpleIcon size={14} weight="bold" className="mt-0.5 shrink-0" />
        {donate.zeffyNote}
      </p>

      <dialog
        ref={dialog}
        aria-label={`Donate to ${site.name}`}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-0 h-[100dvh] max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-ink/75 backdrop:backdrop-blur-sm open:flex sm:m-auto sm:h-[min(56rem,calc(100dvh-3rem))] sm:w-[min(34rem,calc(100vw-3rem))]"
      >
        <div style={{ backgroundColor: ZEFFY_BG }} className="flex min-h-0 flex-1 flex-col overflow-hidden sm:rounded-3xl sm:shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]">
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
          <div className="relative min-h-0 flex-1">
            {!loaded && (
              <div aria-hidden className="absolute inset-0 animate-pulse space-y-4 p-6">
                <div className="h-12 rounded-xl bg-sand/15" />
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-11 rounded-lg bg-sand/15" />
                  <div className="h-11 rounded-lg bg-sand/15" />
                  <div className="h-11 rounded-lg bg-sand/15" />
                  <div className="h-11 rounded-lg bg-sand/15" />
                </div>
                <div className="h-12 rounded-lg bg-sand/25" />
              </div>
            )}
            {open && (
              <iframe
                title={`Donate to ${site.name}, form by Zeffy`}
                src={embed}
                onLoad={() => setLoaded(true)}
                allow="payment"
                className="absolute inset-0 h-full w-full border-0"
              />
            )}
          </div>
          <p className="px-5 py-3 text-center text-xs text-sand/70">
            Trouble with the form?{" "}
            <a href={zeffyForm} target="_blank" rel="noreferrer" className="font-semibold text-sand-light underline underline-offset-2">
              Open it in a new tab
            </a>
          </p>
        </div>
      </dialog>
    </div>
  );
}

function PledgeForm() {
  const [freq, setFreq] = useState<Freq>("once");
  const [amount, setAmount] = useState<number>(donate.tiers[2].amount);
  const [other, setOther] = useState("");
  const [email, setEmail] = useState("");
  const reduce = useReducedMotion();

  const otherNum = Number(other);
  const chosen = other && otherNum > 0 ? otherNum : amount;

  const mailto = `mailto:${site.email}?subject=${encodeURIComponent(`Donation pledge: $${chosen} ${freq === "monthly" ? "monthly" : "one time"}`)}&body=${encodeURIComponent(
    `I would like to give $${chosen} ${freq === "monthly" ? "per month" : "one time"} once online giving opens.\n\nEmail: ${email}`,
  )}`;

  return (
    <form
      className="rounded-3xl bg-bone p-6 text-espresso shadow-[0_30px_80px_-30px_rgba(23,18,16,0.6)] ring-1 ring-espresso/10 md:p-8"
      onSubmit={(e) => {
        e.preventDefault();
        window.location.href = mailto;
      }}
    >
      <div role="radiogroup" aria-label="Frequency" className="relative grid grid-cols-2 rounded-full bg-sand p-1">
        {(["once", "monthly"] as Freq[]).map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={freq === f}
            onClick={() => setFreq(f)}
            className={`relative z-10 rounded-full px-4 py-2.5 text-sm font-bold transition-colors duration-200 ${freq === f ? "text-sand-light" : "text-bark"}`}
          >
            {freq === f && (
              <motion.span
                layoutId="freq-pill"
                className="absolute inset-0 -z-10 rounded-full bg-espresso"
                transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.45, bounce: 0.15 }}
              />
            )}
            {f === "once" ? "One-time" : "Monthly"}
          </button>
        ))}
      </div>

      <p className="mt-6 text-xs font-bold uppercase tracking-[0.14em] text-bark/70">Choose an amount</p>
      <ul className="mt-3 flex flex-col gap-2">
        {donate.tiers.map((t) => {
          const active = !other && amount === t.amount;
          return (
            <li key={t.amount}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setAmount(t.amount);
                  setOther("");
                }}
                className={`flex w-full flex-col items-start gap-2 rounded-2xl px-5 py-3.5 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-3 transition-[background-color,color,transform] duration-150 active:scale-[0.99] ${
                  active ? "bg-espresso text-sand-light" : "bg-sand/60 text-espresso hover:bg-sand"
                }`}
              >
                <span>
                  <span className="display block text-3xl leading-none">${t.amount}</span>
                  <span className={`mt-1 block text-sm ${active ? "text-sand/85" : "text-bark"}`}>{t.label}</span>
                </span>
                <span className={`max-w-full shrink-0 truncate rounded-full px-3 py-1 text-xs font-semibold ${active ? "bg-sand/15 text-sand" : "bg-espresso/8 text-bark"}`}>
                  {t.note}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <label className="mt-4 block">
        <span className="text-xs font-semibold text-bark">Other amount in US dollars</span>
        <span className="mt-1 flex items-center gap-2 rounded-2xl border border-espresso/15 bg-white/70 px-4 focus-within:border-espresso focus-within:ring-2 focus-within:ring-espresso/15">
          <span className="text-bark">$</span>
          <input
            type="number"
            min={1}
            inputMode="numeric"
            value={other}
            onChange={(e) => setOther(e.target.value)}
            placeholder="0"
            className="h-12 w-full bg-transparent text-espresso outline-none placeholder:text-bark/40"
          />
        </span>
      </label>

      <label className="mt-5 block">
        <span className="text-xs font-semibold text-bark">Email</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="mt-1 h-12 w-full rounded-2xl border border-espresso/15 bg-white/70 px-4 text-espresso outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-bark/40 focus:border-espresso focus:ring-2 focus:ring-espresso/15"
        />
      </label>

      <button type="submit" className="btn btn-primary mt-6 h-14 w-full text-base">
        Pledge ${chosen}
        {freq === "monthly" ? " / month" : ""}
      </button>

      <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-bark/80">
        <LockSimpleIcon size={14} weight="bold" className="mt-0.5 shrink-0" />
        {donate.status}
      </p>
    </form>
  );
}
