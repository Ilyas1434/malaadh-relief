#!/usr/bin/env node
// One-time copy of the admin portal's saved data from Vercel Blob to the Cloudflare R2 store:
// QR codes, their scan and click counts, and the encrypted Tech logins list. Uploads in
// progress and sign-in lockout markers are short-lived and are skipped.
//
//   vercel env pull .env.blob --environment=production
//   node --env-file=.env.blob scripts/blob-to-r2.mjs
//   rm .env.blob
//
// Safe to run twice: a file that is already in R2 is copied over with the same contents.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { list } from "@vercel/blob";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(root, "node_modules", ".bin", "wrangler");
const BUCKET = "malaadh-store";
const KEEP = ["qr/", "vault/"];

if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN is missing. Run the `vercel env pull` line at the top of this file first.");
  process.exit(1);
}

let cursor;
let copied = 0;
do {
  const page = await list({ limit: 1000, cursor });
  for (const blob of page.blobs) {
    if (!KEEP.some((p) => blob.pathname.startsWith(p))) continue;
    const res = await fetch(blob.url, { cache: "no-store" });
    if (!res.ok) throw new Error(`Could not read ${blob.pathname} (${res.status}).`);
    const bytes = Buffer.from(await res.arrayBuffer());
    const type = res.headers.get("content-type") ?? "application/octet-stream";
    execFileSync(wrangler, ["r2", "object", "put", `${BUCKET}/${blob.pathname}`, "--pipe", "--remote", "--content-type", type], {
      cwd: root,
      input: bytes,
      stdio: ["pipe", "ignore", "inherit"],
    });
    copied += 1;
    if (copied % 25 === 0) console.log(`Copied ${copied}...`);
  }
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);
console.log(`Done. Copied ${copied} files to R2.`);
