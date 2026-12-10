#!/usr/bin/env node
// Connect the admin portal's Donations list to Givebutter.
//
//   pnpm givebutter:setup
//
// Paste a Givebutter API key when asked (Givebutter dashboard: Settings, Integrations, API).
// What you paste is not shown, saved to a file, or written to your shell history. It is
// checked with Givebutter and stored in the live site's settings on Cloudflare.
import { setSecrets } from "./cloudflare-secrets.mjs";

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

const key = await askHidden("Paste the Givebutter API key, then press Enter (it will not show): ");
if (!key) {
  console.error("Nothing was pasted. Nothing changed.");
  process.exit(1);
}

const res = await fetch("https://api.givebutter.com/v1/campaigns?per_page=1", { headers: { authorization: `Bearer ${key}`, accept: "application/json" } }).catch(() => null);
if (!res) {
  console.error("Could not reach Givebutter. Check the internet connection and try again. Nothing changed.");
  process.exit(1);
}
if (res.status === 401) {
  console.error("Givebutter did not accept that key. Create a new one in Givebutter (Settings, Integrations, API) and try again. Nothing changed.");
  process.exit(1);
}
if (!res.ok) {
  console.error(`Givebutter answered with an error (${res.status}). Try again in a minute. Nothing changed.`);
  process.exit(1);
}
console.log("Givebutter accepted the key.");

try {
  setSecrets({ GIVEBUTTER_API_KEY: key });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
console.log("Done. Open the admin portal and the Donations list will fill in.");
