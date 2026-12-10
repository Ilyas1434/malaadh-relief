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

- **What happens on upload:** the browser sends the file to a Vercel Blob store, then the portal starts the "Add video" GitHub Action. The action runs `scripts/add-video.mjs` (shrink, cover, add to `videos.json`) and commits, which publishes the site. The raw upload is deleted afterwards. It takes about 3 to 4 minutes.
- **Sign-in:** the password is stored only as a scrypt hash. Sessions are a signed, HttpOnly cookie that lasts 7 days. Five wrong passwords from one visitor, or thirty overall, lock sign-in for 15 minutes.
- **Settings (in Vercel, never in this repo):** `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, `GITHUB_DISPATCH_TOKEN` (a fine-grained GitHub token for this repo with Contents: read and write, and Actions: read), and `BLOB_READ_WRITE_TOKEN` (added by Vercel when the Blob store is connected).
- **Set or change the password:** `pnpm admin:setup`. It asks for the password without showing it. `pnpm admin:setup --local` writes test settings to `.env.local`.
- **Test the publishing job without publishing:** run the "Add video" action by hand with `dry_run` ticked.
- **QR codes and scan numbers:** the portal makes named QR codes that point at `/q/<code>`, which opens the donate page. The donate page reports a scan when it opens from a code and a press when "Donate now" is tapped, once each per visit, with nothing about the visitor. Each report is a small marker in the Blob store under `qr/`; the numbers are counted from the markers. The redirect also adds `utm_source=qr&utm_campaign=<code>`, which Givebutter files with any donation, so the portal shows what each code raised.
- **Donations list:** read from the Givebutter API each time the portal opens, and never stored here. Each donation shows its fund and, if the donor came from a QR code, which one. It needs `GIVEBUTTER_API_KEY` in Vercel: run `pnpm givebutter:setup` and paste a key from Givebutter (Settings, Integrations, API). Without it the portal shows how to connect.
