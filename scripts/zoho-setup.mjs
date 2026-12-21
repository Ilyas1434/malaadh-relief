#!/usr/bin/env node
// Connect the live site to Zoho Books, so donations can be written into the books.
//
//   pnpm zoho:setup
//
// Before running it, in https://api-console.zoho.com open the Self Client:
//   1. "Client Secret" tab: copy the Client ID and the Client Secret.
//   2. "Generate Code" tab: scope ZohoBooks.fullaccess.all, duration 10 minutes, any
//      description. Press Create and copy the code. It works once and expires in 10 minutes,
//      so run this script straight after.
//
// What you paste is not shown, saved to a file, or written to your shell history. The code is
// swapped with Zoho for a long-lived token, and that is stored in the live site's settings on
// Cloudflare.
import { setSecrets } from "./cloudflare-secrets.mjs";

function ask(question, { hidden = true } = {}) {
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
        else {
          value += ch;
          if (!hidden) process.stdout.write(ch);
        }
      }
    };
    input.on("data", onData);
  });
}

const stop = (message) => {
  console.error(`${message} Nothing changed.`);
  process.exit(1);
};

const id = await ask("Paste the Client ID, then press Enter (it will not show): ");
const secret = await ask("Paste the Client Secret, then press Enter: ");
const code = await ask("Paste the code from the Generate Code tab, then press Enter: ");
if (!id || !secret || !code) stop("One of the three was empty.");

// Zoho keeps each account in one region, and only that region knows the Self Client.
const regions = ["zoho.com", "zoho.eu", "zoho.in", "zoho.com.au", "zoho.jp", "zohocloud.ca", "zoho.sa"];
let grant = null;
let accounts = "";
let reached = false;
for (const region of regions) {
  const url = `https://accounts.${region}`;
  const res = await fetch(`${url}/oauth/v2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: id, client_secret: secret, code }),
  }).catch(() => null);
  const answer = res ? await res.json().catch(() => null) : null;
  if (!answer) continue;
  reached = true;
  grant = answer;
  accounts = url;
  if (grant.error !== "invalid_client") break;
}
if (!reached) stop("Could not reach Zoho. Check the internet connection and try again.");
if (grant?.error === "invalid_client") stop("Zoho did not recognise the Client ID or Client Secret. Copy them again from the Self Client's Client Secret tab.");
if (grant?.error === "invalid_code") stop("Zoho did not accept the code. Codes work once and expire after 10 minutes. Generate a new one and run this again.");
if (!grant?.access_token) stop(`Zoho answered with an error (${grant?.error ?? "unknown"}).`);
if (!grant.refresh_token) stop("Zoho did not send a long-lived token. Generate a new code and run this again.");

const api = `${grant.api_domain ?? "https://www.zohoapis.com"}/books/v3`;
const zoho = async (path) => {
  const res = await fetch(`${api}${path}`, { headers: { authorization: `Zoho-oauthtoken ${grant.access_token}` } }).catch(() => null);
  return res ? { status: res.status, body: await res.json().catch(() => null) } : null;
};

const orgs = await zoho("/organizations");
if (!orgs) stop("Could not reach Zoho Books.");
const list = orgs.body?.organizations ?? [];
if (!list.length) stop(`Zoho Books did not list an organization (${orgs.body?.message ?? orgs.status}). Check that the code's scope was ZohoBooks.fullaccess.all and that the Zoho Books account is set up.`);

let org = list[0];
if (list.length > 1) {
  list.forEach((o, i) => console.log(`  ${i + 1}. ${o.name}`));
  const pick = Number(await ask("More than one organization. Type the number of Malaadh Relief's: ", { hidden: false }));
  org = list[pick - 1] ?? stop("That number is not on the list.");
}
console.log(`Connected to "${org.name}" in Zoho Books.`);

// A first real read, to find out now if the plan does not allow API access.
const check = await zoho(`/chartofaccounts?organization_id=${org.organization_id}&per_page=1`);
if (!check || check.body?.code !== 0) {
  stop(`Zoho Books would not let the site read the books (${check?.body?.message ?? check?.status ?? "no answer"}). The plan may not include API access.`);
}

try {
  setSecrets({
    ZOHO_CLIENT_ID: id,
    ZOHO_CLIENT_SECRET: secret,
    ZOHO_REFRESH_TOKEN: grant.refresh_token,
    ZOHO_ORG_ID: String(org.organization_id),
    ZOHO_ACCOUNTS_URL: accounts,
    ZOHO_API_URL: api,
  });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
console.log("Done. Zoho Books is connected to the live site.");
