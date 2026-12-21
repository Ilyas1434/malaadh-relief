# Malaadh Relief

Website for Malaadh Relief, a student-run humanitarian nonprofit carrying aid by hand to families and clinics in Sudan.

## Stack

Next.js 16 (App Router), Tailwind CSS v4, Motion, Phosphor Icons. Fonts: Bebas Neue, Manrope, Aref Ruqaa via `next/font`.

## Editing the site

- All copy, links, and video slots live in `src/lib/content.ts`.
- To add one of Ryan's videos, run `pnpm video:add path/to/video.mp4 "Title"`, then commit and push. It shrinks the file, draws a cover in Ryan's style, and adds the entry to `src/lib/videos.json`. The newest video becomes "Latest" on the home page and joins the library at `/watch`. Needs ffmpeg.
  - Start a new trip with `--series sudan-2027 --series-title "Sudan, 2027"`.
  - Covers come from `scripts/video-covers` (her drawings on her colours). `pnpm video:covers --all` redraws them; edit `LOOKS` and `CHOSEN` in `build.mjs` to change a cover. Needs Google Chrome.
- The other video slots (program pages, the trip page) take a `video` in `src/lib/content.ts`:
  - `{ kind: "instagram", url: "https://www.instagram.com/reel/..." }`
  - `{ kind: "file", src: "/videos/clip.mp4", poster: "/videos/clip.jpg" }`
- Brand assets (logo layers as SVG + PNG) are in `public/brand/`.
- Donate button opens a placeholder modal until a payment link exists. Swap `openDonate` for a link in `Nav.tsx`, `HeroClient.tsx`, and `DonateSection.tsx`.

## Run

```bash
pnpm install
pnpm dev
```

## Admin portal

`admin.malaadh.org` (the `/admin` page) lets Ryan sign in and add a video without a laptop.

- **What happens on upload:** the browser sends the file in 20 MB parts to the R2 store, then the portal starts the "Add video" GitHub Action. The action runs `scripts/add-video.mjs` (shrink, cover, add to `videos.json`) and commits, which publishes the site. The raw upload is deleted afterwards. It takes about 3 to 4 minutes.
- **Sign-in:** the password is stored only as a scrypt hash. Sessions are a signed, HttpOnly cookie that lasts 7 days. Five wrong passwords from one visitor, or thirty overall, lock sign-in for 15 minutes.
- **Settings (Cloudflare Worker secrets, never in this repo):** `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, `ADMIN_VAULT_KEY`, `GIVEBUTTER_API_KEY` and `GITHUB_DISPATCH_TOKEN` (a fine-grained GitHub token for this repo with Contents: read and write, and Actions: read). The portal's storage is the `malaadh-store` R2 bucket, bound as `STORE` in `wrangler.jsonc`.
- **Set or change the password:** `pnpm admin:setup`. It asks for the password without showing it. `pnpm admin:setup --local` writes test settings to `.env.local`.
- **Test the publishing job without publishing:** run the "Add video" action by hand with `dry_run` ticked.
- **QR codes and scan numbers:** the portal makes named QR codes that point at `/q/<code>`, which opens the donate page. The donate page reports a scan when it opens from a code and a press when "Donate now" is tapped, once each per visit, with nothing about the visitor. Each report is a small marker in the Blob store under `qr/`; the numbers are counted from the markers. The redirect also adds `utm_source=qr&utm_campaign=<code>`, which Givebutter files with any donation, so the portal shows what each code raised.
- **Videos on other pages:** under each video in "On the site now", Ryan picks the pages it also shows on (Sudan: Getting there, Orphan care, Essential food supplies, Medical aid, Sudan: Naloxone partnership). The picks are saved as `places` on each video in `videos.json` by the same "Organize videos" job. The spots are listed in `src/lib/places.ts`; add one there and render `<PlacedVideos place="…" />` where it goes. Every video is always in the library at `/watch`.
- **Tech logins:** a list of every account Malaadh uses (service, sign-in page, login, password, two-step, who has it, notes). The whole list is encrypted with AES-256-GCM before it is stored in the Blob store under `vault/`, with the key in `ADMIN_VAULT_KEY`. The list is sent to the page without passwords. A password is fetched on its own and only after the admin password is typed again (then for 5 minutes, in a separate signed cookie). Wrong tries count towards the sign-in lockout. `pnpm admin:setup` creates `ADMIN_VAULT_KEY` the first time and never changes it; a new key makes the saved list unreadable.
- **Donations list:** read from the Givebutter API each time the portal opens, and never stored here. Each donation shows its fund and, if the donor came from a QR code, which one. It needs the `GIVEBUTTER_API_KEY` secret on Cloudflare: run `pnpm givebutter:setup` and paste a key from Givebutter (Settings, Integrations, API). Without it the portal shows how to connect.
- **Books (Zoho Books):** each online gift is filed as a journal in Zoho Books: the "Givebutter" account (money Givebutter is holding) and the fund's "Donations: …" income account both go up. Each Givebutter payout is filed as a journal that moves the gifts out of "Givebutter", puts what arrived into the bank account, and files the difference as "Payment Processing Fees". Journals carry the Givebutter number as their reference (`GB-…` for gifts, `GBP-…` for payouts), and nothing about donors is sent. The code is in `src/lib/books/`. A sync runs when Givebutter calls `/api/givebutter/webhook` (a gift or refund), once a day from the "Sync books" GitHub Action, and from the portal's "Sync now" button. It only files what is missing, so extra runs are harmless. Refunds of gifts already filed are flagged in the portal, not reversed. Connect with `pnpm zoho:setup` (a Zoho API console Self Client). Secrets on Cloudflare: `ZOHO_*`, `BOOKS_SYNC_TOKEN` (also a GitHub Actions secret), `GIVEBUTTER_WEBHOOK_SECRET`.
