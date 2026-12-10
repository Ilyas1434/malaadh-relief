import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import * as store from "./store";

/**
 * Tech logins: every account Malaadh runs on, kept in one place for whoever looks after it.
 *
 * The whole list is encrypted (AES-256-GCM) before it is stored, with a key that lives only
 * in the ADMIN_VAULT_KEY setting. The stored file is unreadable without it. Passwords are
 * never sent to the page with the list: each one has to be asked for separately, and only
 * after typing the admin password again.
 *
 * `pnpm admin:setup` creates the key once and leaves it alone after that. Losing or changing
 * the key makes the saved list unreadable.
 */

export type Login = {
  id: string;
  service: string;
  url: string;
  username: string;
  password: string;
  twoFactor: string;
  owner: string;
  notes: string;
  updated: number;
};
/** What the page gets: everything but the password. */
export type LoginRow = Omit<Login, "password"> & { hasPassword: boolean };

export const LIMITS = { service: 80, url: 300, username: 200, password: 500, twoFactor: 120, owner: 80, notes: 1000 } as const;
export const MAX_LOGINS = 200;

const PREFIX = "vault/logins-";
const AAD = Buffer.from("malaadh-tech-logins-v1");

function key(): Buffer | null {
  const raw = process.env.ADMIN_VAULT_KEY ?? "";
  const k = Buffer.from(raw, "base64url");
  return k.length === 32 ? k : null;
}

export const vaultReady = () => key() !== null;

function seal(logins: Login[]): string {
  const k = key();
  if (!k) throw new Error("ADMIN_VAULT_KEY is not set.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  cipher.setAAD(AAD);
  const data = Buffer.concat([cipher.update(JSON.stringify(logins), "utf8"), cipher.final()]);
  return JSON.stringify({ v: 1, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") });
}

function open(text: string): Login[] {
  const k = key();
  if (!k) throw new Error("ADMIN_VAULT_KEY is not set.");
  const box = JSON.parse(text) as { v: number; iv: string; tag: string; data: string };
  const decipher = createDecipheriv("aes-256-gcm", k, Buffer.from(box.iv, "base64"));
  decipher.setAAD(AAD);
  decipher.setAuthTag(Buffer.from(box.tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(box.data, "base64")), decipher.final()]);
  return JSON.parse(plain.toString("utf8")) as Login[];
}

/** Saved copies, newest first. Normally there is one; older ones are cleared after each save. */
async function copies() {
  return (await store.list(PREFIX, 100)).sort((a, b) => b.at - a.at);
}

export async function load(): Promise<Login[]> {
  const [latest] = await copies();
  if (!latest) return [];
  const text = await store.get(latest.key);
  if (text === null) throw new Error("Could not read the saved logins.");
  return open(text);
}

/** Saves the whole list as a new copy, then deletes the older copies. */
export async function save(logins: Login[]) {
  const key = `${PREFIX}${Date.now()}-${store.tail()}.json`;
  await store.put(key, seal(logins), "application/json");
  const old = (await copies()).filter((c) => c.key !== key);
  if (old.length) await store.remove(old.map((c) => c.key)).catch(() => {});
}

export const toRow = ({ password, ...rest }: Login): LoginRow => ({ ...rest, hasPassword: password.length > 0 });

export const newId = () => randomUUID();

/** The accounts a small nonprofit like Malaadh usually has. A starting point; nothing is filled in. */
export const STARTERS: { service: string; url: string }[] = [
  { service: "Admin portal", url: "https://admin.malaadh.org" },
  { service: "GitHub (website code)", url: "https://github.com/login" },
  { service: "Cloudflare (website hosting, domain and email)", url: "https://dash.cloudflare.com/login" },
  { service: "Google (Drive / Workspace)", url: "https://accounts.google.com" },
  { service: "Givebutter (donations)", url: "https://givebutter.com" },
  { service: "Zeffy (donations)", url: "https://www.zeffy.com" },
  { service: "Bank of America", url: "https://www.bankofamerica.com/smallbusiness/" },
  { service: "Square", url: "https://squareup.com/login" },
  { service: "LaunchGood", url: "https://www.launchgood.com/login" },
  { service: "Instagram", url: "https://www.instagram.com/accounts/login/" },
  { service: "TikTok", url: "https://www.tiktok.com/login" },
  { service: "YouTube", url: "https://studio.youtube.com" },
  { service: "Tennessee Secretary of State", url: "https://sos.tn.gov/businesses" },
  { service: "IRS (EIN and 501(c)(3))", url: "https://www.irs.gov/charities-non-profits" },
];
