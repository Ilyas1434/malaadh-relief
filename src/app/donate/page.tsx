import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeftIcon,
  BowlFoodIcon,
  CaretDownIcon,
  CheckIcon,
  FirstAidKitIcon,
  HandHeartIcon,
  PackageIcon,
  LockSimpleIcon,
  HandshakeIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/dist/ssr";
import { PledgeForm } from "@/components/DonateForm";
import { GiveBar, GiveButton } from "@/components/Give";
import { CalligraphyMark } from "@/components/BrandMark";
import { JsonLd } from "@/components/JsonLd";
import { donate, givebutter, seo, site } from "@/lib/content";
import { breadcrumbLd, faqLd, pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta("/donate", seo.donate.title, seo.donate.description);

const icons = [HandHeartIcon, HandshakeIcon, UsersThreeIcon];
const giveIcons = [BowlFoodIcon, FirstAidKitIcon, PackageIcon];

function TopBar() {
  return (
    <div className="flex items-center justify-between">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-sand/80 transition-colors hover:text-sand-light">
        <ArrowLeftIcon size={16} weight="bold" /> Back to {site.name}
      </Link>
      <Link href="/" aria-label={site.name} className="h-7 text-sand-light">
        <CalligraphyMark className="block h-full" />
      </Link>
    </div>
  );
}

function FinePrint({ className = "" }: { className?: string }) {
  return (
    <div className={`space-y-3 text-xs leading-relaxed text-sand/55 ${className}`}>
      <p>
        {site.registration} Questions about giving? Email{" "}
        <a className="underline underline-offset-2 hover:text-sand" href={`mailto:${site.email}`}>
          {site.email}
        </a>
        .
      </p>
      <p>Donations go wherever the need is greatest.</p>
    </div>
  );
}

/** Online giving: one ask and one button, centred, with the reasons to trust it right under the button. */
function GivePage() {
  return (
    <>
      <div className="mx-auto max-w-6xl px-4 pt-6 pb-28 md:pb-28">
        <TopBar />

        <section className="mx-auto flex max-w-3xl flex-col items-center pt-14 text-center md:pt-20">
          <p className="inline-block rounded-full bg-sand/10 px-3 py-1 text-xs font-bold tracking-[0.14em] text-sand uppercase">Donate</p>
          <h1 className="display mt-5 text-[clamp(3.25rem,10vw,7rem)] text-sand-light">{donate.giveHeading}</h1>
          <p className="mt-5 max-w-[40ch] text-lg leading-relaxed text-sand/85 md:text-xl">{donate.giveBody}</p>

          <GiveButton main className="mt-9 w-full max-w-sm" />

          <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-sand-light">
            <LockSimpleIcon size={16} weight="bold" className="text-clay" />
            {donate.givePromise}
          </p>
        </section>

        <section className="mx-auto mt-16 max-w-5xl md:mt-24">
          <p className="text-center text-xs font-bold tracking-[0.14em] text-clay uppercase">{donate.coversLabel}</p>
          <ul className="mt-5 grid gap-3 md:grid-cols-3">
            {donate.gives.map((g, i) => {
              const Icon = giveIcons[i];
              return (
                <li key={g.title} className="flex items-start gap-4 rounded-3xl bg-sand/[0.06] p-5 ring-1 ring-sand/10 md:flex-col md:p-6">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sand text-espresso">
                    <Icon size={22} weight="regular" />
                  </span>
                  <span>
                    <span className="display block text-3xl leading-none text-sand-light">{g.title}</span>
                    <span className="mt-2 block text-sm leading-relaxed text-sand/75">{g.body}</span>
                  </span>
                </li>
              );
            })}
          </ul>

          <ul className="mt-10 grid gap-6 border-t border-sand/15 pt-10 md:grid-cols-3">
            {donate.reasons.map((r, i) => {
              const Icon = icons[i];
              return (
                <li key={r.title} className="flex gap-4">
                  <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full border border-sand/20 text-sand">
                    <Icon size={20} weight="regular" />
                  </span>
                  <div>
                    <p className="font-semibold text-sand-light">{r.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-sand/75">{r.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mx-auto mt-16 grid max-w-5xl gap-8 border-t border-sand/15 pt-12 md:mt-24 md:grid-cols-2 md:gap-14 md:pt-16">
          <div>
            <p className="text-xs font-bold tracking-[0.14em] text-clay uppercase">{donate.proofLabel}</p>
            <h2 className="display mt-4 text-[clamp(2.5rem,6vw,4.25rem)] leading-[0.95] text-sand-light">{donate.proofHeading}</h2>
          </div>
          <div>
            {donate.proof.map((p) => (
              <p key={p} className="mb-4 leading-relaxed text-sand/85">
                {p}
              </p>
            ))}
            <p className="mt-8 text-xs font-bold tracking-[0.14em] text-clay uppercase">{donate.deliveredLabel}</p>
            <ul className="mt-4 space-y-3">
              {donate.delivered.map((d) => (
                <li key={d} className="flex gap-3 text-sand-light">
                  <CheckIcon size={18} weight="bold" className="mt-1 shrink-0 text-clay" />
                  {d}
                </li>
              ))}
            </ul>
            <Link href="/work/sudan" className="mt-6 inline-block text-sm font-semibold text-sand underline underline-offset-4 hover:text-sand-light">
              Read about the trip
            </Link>
          </div>
        </section>

        <section className="mx-auto mt-16 max-w-3xl md:mt-24">
          <h2 className="display text-center text-4xl text-sand-light md:text-5xl">{donate.faqHeading}</h2>
          <div className="mt-8 divide-y divide-sand/15 border-y border-sand/15">
            {donate.faq.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 font-semibold text-sand-light [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <CaretDownIcon size={18} weight="bold" className="shrink-0 text-sand/60 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <p className="max-w-[62ch] pb-5 leading-relaxed text-sand/80">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto mt-16 flex max-w-xl flex-col items-center text-center md:mt-24">
          <p className="display text-4xl text-sand-light md:text-5xl">{donate.giveAgain}</p>
          <GiveButton className="mt-6 w-full max-w-sm" />
          <p className="mt-5 text-xs leading-relaxed text-sand/60">{donate.givingNote}</p>
        </section>

        <FinePrint className="mx-auto mt-16 max-w-xl text-center" />
      </div>
      <GiveBar />
    </>
  );
}

/** Before online giving is on: the reasons beside a form that takes a pledge by email. */
function PledgePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-20 md:pb-28">
      <TopBar />
      <div className="mt-12 grid gap-12 md:mt-16 md:grid-cols-12 md:gap-10">
        <div className="md:col-span-6 lg:col-span-5">
          <p className="inline-block rounded-full bg-sand/10 px-3 py-1 text-xs font-bold tracking-[0.14em] text-sand uppercase">Donate</p>
          <h1 className="display mt-5 text-[clamp(3rem,7vw,5.5rem)] text-sand-light">{donate.pageHeading}</h1>
          <p className="mt-6 max-w-[48ch] text-lg leading-relaxed text-sand/85">{donate.pageBody}</p>
          <ul className="mt-10 space-y-6">
            {donate.reasons.map((r, i) => {
              const Icon = icons[i];
              return (
                <li key={r.title} className="flex gap-4">
                  <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full border border-sand/20 text-sand">
                    <Icon size={20} weight="regular" />
                  </span>
                  <div>
                    <p className="font-semibold text-sand-light">{r.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-sand/75">{r.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="md:col-span-6 lg:col-span-6 lg:col-start-7">
          <PledgeForm />
        </div>
      </div>
      <FinePrint className="mt-16 max-w-2xl" />
    </div>
  );
}

export default function DonatePage() {
  return (
    <main className="min-h-[100dvh] overflow-x-clip bg-espresso text-sand">
      <JsonLd data={givebutter.campaign ? [breadcrumbLd([{ name: "Donate", path: "/donate" }]), faqLd(donate.faq)] : breadcrumbLd([{ name: "Donate", path: "/donate" }])} />
      {givebutter.campaign ? <GivePage /> : <PledgePage />}
    </main>
  );
}
