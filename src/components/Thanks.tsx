"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckIcon, ShareNetworkIcon } from "@phosphor-icons/react/dist/ssr";
import { thanks } from "@/lib/content";

/** "Your $50 gift is on its way…", using the amount Givebutter reported, or the plain line without one. */
export function GiftLine({ className = "" }: { className?: string }) {
  const raw = Number(useSearchParams().get("amount"));
  const amount =
    Number.isFinite(raw) && raw > 0 && raw < 1_000_000
      ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: raw % 1 ? 2 : 0 }).format(raw)
      : null;
  return <p className={className}>{amount ? thanks.withAmount(amount) : thanks.plain}</p>;
}

/** Opens the phone's share sheet with the donate page, or copies the link where there is none. */
export function ShareButton() {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}/donate`;
    if (navigator.share) {
      await navigator.share({ title: "Malaadh Relief", text: thanks.shareText, url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button type="button" onClick={share} className="btn btn-on-dark h-13 px-8">
      {copied ? <CheckIcon size={18} weight="bold" /> : <ShareNetworkIcon size={18} weight="bold" />}
      {copied ? "Link copied" : "Share the donate page"}
    </button>
  );
}
