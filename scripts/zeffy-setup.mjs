#!/usr/bin/env node
// Connect the admin portal's Donations list to Zeffy.
//
//   pnpm zeffy:setup
//
// Paste a Zeffy API key when asked (Zeffy dashboard: Settings, Integrations). What you
// paste is not shown, saved to a file, or written to your shell history. It is checked
// with Zeffy, stored in the live site's settings on Vercel, and the site is republished.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const input = process.stdin;
    if (!input.isTTY) {
      input.resume();
      input.once("data", (d) => (input.pause(), resolve(d.toString().trim())));
      return;
    }
    let value = "";
    input.setRawMode(true);
    input.resume();
    const onData = (chunk) => {
      for (const ch of chunk.toString()) {
        if (ch === "\r" || ch === "\n") {
          input.setRawMode(false);
          input.pause();
          input.off("data", onData);
          process.stdout.write("\n");
          return resolve(value.trim());
        }
        if (ch === "\u0003") process.exit(1);
        if (ch === "\u007f") value = value.slice(0, -1);
        else value += ch;
      }
    };
    input.on("data", onData);
  });
}

const key = await askHidden("Paste the Zeffy API key, then press Enter (it will not show): ");
if (!key) {
  console.error("Nothing was pasted. Nothing changed.");
  process.exit(1);
}

const res = await fetch("https://api.zeffy.com/api/v1/campaigns?limit=1", { headers: { authorization: `Bearer ${key}` } }).catch(() => null);
if (!res) {
  console.error("Could not reach Zeffy. Check the internet connection and try again. Nothing changed.");
  process.exit(1);
}
if (res.status === 401) {
  console.error("Zeffy did not accept that key. Create a new one in Zeffy (Settings, Integrations) and try again. Nothing changed.");
  process.exit(1);
}
if (!res.ok) {
  console.error(`Zeffy answered with an error (${res.status}). Try again in a minute. Nothing changed.`);
  process.exit(1);
}
console.log("Zeffy accepted the key.");

try {
  execFileSync("vercel", ["env", "rm", "ZEFFY_API_KEY", "production", "--yes"], { cwd: root, stdio: "ignore" });
} catch {}
try {
  execFileSync("vercel", ["env", "add", "ZEFFY_API_KEY", "production", "--sensitive"], { cwd: root, input: key, stdio: ["pipe", "ignore", "inherit"] });
} catch {
  console.error("Could not save the key to Vercel. Run `vercel login`, then run this again.");
  process.exit(1);
}
console.log("Saved to the site's settings.");

// Settings only reach the live site when it is published again.
try {
  execFileSync("vercel", ["redeploy", "malaadh.org", "--target", "production"], { cwd: root, stdio: "inherit" });
  console.log("Done. Open the admin portal and the Donations list will fill in.");
} catch {
  console.log("Saved. Publish the site once more (push any change) for it to take effect.");
}
