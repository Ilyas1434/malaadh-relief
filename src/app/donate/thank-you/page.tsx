import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeftIcon, HandHeartIcon, InstagramLogoIcon, PackageIcon, StorefrontIcon } from "@phosphor-icons/react/dist/ssr";
import { CalligraphyMark } from "@/components/BrandMark";
import { GiftLine, ShareButton } from "@/components/Thanks";
import { site, thanks } from "@/lib/content";

export const metadata: Metadata = {
  title: "Thank you",
  description: thanks.plain,
  robots: { index: false, follow: false },
};

const icons = [StorefrontIcon, PackageIcon, InstagramLogoIcon];

/** Where a donor lands once Givebutter confirms their gift. */
export default function ThankYouPage() {
  return (
    <main className="min-h-[100dvh] overflow-x-clip bg-espresso text-sand">
      <div className="mx-auto max-w-6xl px-4 pt-6 pb-20 md:pb-28">
        <div className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-sand/80 transition-colors hover:text-sand-light">
            <ArrowLeftIcon size={16} weight="bold" /> Back to {site.name}
          </Link>
          <Link href="/" aria-label={site.name} className="h-7 text-sand-light">
            <CalligraphyMark className="block h-full" />
          </Link>
        </div>

        <section className="thanks-in mx-auto flex max-w-3xl flex-col items-center pt-16 text-center md:pt-24">
          <span className="grid size-16 place-items-center rounded-full bg-sand text-espresso shadow-[0_18px_50px_-18px_rgba(239,220,196,0.55)]">
            <HandHeartIcon size={30} weight="fill" />
          </span>
          <h1 className="display mt-7 text-[clamp(4rem,13vw,9rem)] leading-[0.9] text-sand-light">{thanks.heading}</h1>
          <Suspense fallback={<p className="mt-6 max-w-[34ch] text-xl leading-relaxed text-sand/90 md:text-2xl">{thanks.plain}</p>}>
            <GiftLine className="mt-6 max-w-[34ch] text-xl leading-relaxed text-sand/90 md:text-2xl" />
          </Suspense>
          <p className="mt-4 max-w-[46ch] text-sm leading-relaxed text-sand/60">{thanks.receipt}</p>
        </section>

        <section className="thanks-in thanks-in-2 mx-auto mt-16 max-w-5xl md:mt-24">
          <p className="text-center text-xs font-bold tracking-[0.14em] text-clay uppercase">{thanks.nextLabel}</p>
          <ol className="mt-6 grid gap-3 md:grid-cols-3">
            {thanks.next.map((step, i) => {
              const Icon = icons[i];
              return (
                <li key={step.title} className="flex items-start gap-4 rounded-3xl bg-sand/[0.06] p-5 ring-1 ring-sand/10 md:flex-col md:p-6">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full border border-sand/20 text-sand">
                    <Icon size={22} weight="regular" />
                  </span>
                  <span>
                    <span className="block font-semibold text-sand-light">{step.title}</span>
                    <span className="mt-1.5 block text-sm leading-relaxed text-sand/75">{step.body}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <section className="thanks-in thanks-in-3 mx-auto mt-16 flex max-w-xl flex-col items-center text-center md:mt-24">
          <p className="display text-4xl text-sand-light md:text-5xl">{thanks.shareHeading}</p>
          <p className="mt-3 text-sand/75">{thanks.shareBody}</p>
          <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <ShareButton />
            <a href={site.instagram} target="_blank" rel="noreferrer" className="btn btn-ghost-on-dark h-13">
              <InstagramLogoIcon size={18} weight="bold" /> {site.instagramHandle}
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
