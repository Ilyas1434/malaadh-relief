import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { del, list, put } from "@vercel/blob";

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

// Without the upload store (local development) the list lives in memory.
const stored = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
let local: Login[] = [];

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

async function copies() {
  const { blobs } = await list({ prefix: PREFIX, limit: 100 });
  return blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

export async function load(): Promise<Login[]> {
  if (!stored()) return local.map((l) => ({ ...l }));
  const [latest] = await copies();
  if (!latest) return [];
  const res = await fetch(latest.url, { cache: "no-store" });
  if (!res.ok) throw new Error("Could not read the saved logins.");
  return open(await res.text());
}

/**
 * Saves the whole list. Each save is a new file under an unguessable name, and the older
 * ones are then deleted, so a cached copy of an old file is never served in its place.
 */
export async function save(logins: Login[]) {
  const sealed = seal(logins);
  if (!stored()) {
    local = logins.map((l) => ({ ...l }));
    return;
  }
  const made = await put(`${PREFIX}${Date.now()}.json`, sealed, { access: "public", addRandomSuffix: true, contentType: "application/json" });
  const old = (await copies()).filter((b) => b.url !== made.url);
  if (old.length) await del(old.map((b) => b.url)).catch(() => {});
}

export const toRow = ({ password, ...rest }: Login): LoginRow => ({ ...rest, hasPassword: password.length > 0 });

export const newId = () => randomUUID();

/** The accounts a small nonprofit like Malaadh usually has. A starting point; nothing is filled in. */
export const STARTERS: { service: string; url: string }[] = [
  { service: "Admin portal", url: "https://admin.malaadh.org" },
  { service: "GitHub (website code)", url: "https://github.com/login" },
  { service: "Vercel (website hosting)", url: "https://vercel.com/login" },
  { service: "Cloudflare (domain and email)", url: "https://dash.cloudflare.com/login" },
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
