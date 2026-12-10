import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { R2Bucket, R2UploadedPart } from "@cloudflare/workers-types";

/**
 * The admin portal's private storage: a Cloudflare R2 bucket (the STORE binding).
 *
 * It holds QR codes and their counts, the encrypted Tech logins list, sign-in lockout
 * markers, and videos while they are being uploaded. Nothing in it is served to visitors
 * directly. Without the binding (for example a plain `node` script) everything lives in
 * memory and is lost on restart.
 *
 * Keys that record an event start their file name with Date.now(), so times are read from
 * the key itself and survive copying the files somewhere else.
 */

declare global {
  interface CloudflareEnv {
    STORE?: R2Bucket;
  }
}

export type Item = { key: string; at: number };

const memory = new Map<string, { body: string; at: number }>();

async function bucket(): Promise<R2Bucket | null> {
  try {
    const { env } = await getCloudflareContext({ async: true });
    return env.STORE ?? null;
  } catch {
    return null;
  }
}

/** The Date.now() in a key's file name ("1765400000000-x.txt", "logins-1765400000000-x.json"), or 0. */
export function timeOf(key: string) {
  const match = /(?:^|-)(\d{13})(?=[-.])/.exec(key.slice(key.lastIndexOf("/") + 1));
  return match ? Number(match[1]) : 0;
}

/** A short random tail so two writes in the same millisecond never collide. */
export const tail = () => Math.random().toString(36).slice(2, 10);

export async function put(key: string, body: string, contentType: string) {
  const b = await bucket();
  if (!b) {
    memory.set(key, { body, at: Date.now() });
    return;
  }
  await b.put(key, body, { httpMetadata: { contentType } });
}

export async function get(key: string): Promise<string | null> {
  const b = await bucket();
  if (!b) return memory.get(key)?.body ?? null;
  const object = await b.get(key);
  return object ? object.text() : null;
}

/** Every key under a prefix, up to `max`. */
export async function list(prefix: string, max = 1000): Promise<Item[]> {
  const b = await bucket();
  if (!b) return [...memory.keys()].filter((k) => k.startsWith(prefix)).slice(0, max).map((key) => ({ key, at: timeOf(key) }));
  const out: Item[] = [];
  let cursor: string | undefined;
  do {
    const page = await b.list({ prefix, limit: 1000, cursor });
    out.push(...page.objects.map((o) => ({ key: o.key, at: timeOf(o.key) || o.uploaded.getTime() })));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor && out.length < max);
  return out.slice(0, max);
}

export async function exists(key: string) {
  const b = await bucket();
  if (!b) return memory.has(key);
  return (await b.head(key)) !== null;
}

export async function remove(keys: string[]) {
  if (!keys.length) return;
  const b = await bucket();
  if (!b) {
    keys.forEach((k) => memory.delete(k));
    return;
  }
  for (let i = 0; i < keys.length; i += 1000) await b.delete(keys.slice(i, i + 1000));
}

/* Large uploads (videos). The browser sends the file in parts; each part is a separate request. */

async function needBucket() {
  const b = await bucket();
  if (!b) throw new Error("Uploads need the R2 store. Run the site with `pnpm preview` or deploy it.");
  return b;
}

export async function startUpload(key: string, contentType: string) {
  const upload = await (await needBucket()).createMultipartUpload(key, { httpMetadata: { contentType } });
  return upload.uploadId;
}

export async function uploadPart(key: string, uploadId: string, part: number, body: ReadableStream | ArrayBuffer) {
  const upload = (await needBucket()).resumeMultipartUpload(key, uploadId);
  // The two ReadableStream types (DOM and Workers) are the same thing at runtime.
  return upload.uploadPart(part, body as never);
}

export async function finishUpload(key: string, uploadId: string, parts: R2UploadedPart[]) {
  const upload = (await needBucket()).resumeMultipartUpload(key, uploadId);
  const object = await upload.complete(parts);
  return object.size;
}

export async function abortUpload(key: string, uploadId: string) {
  await (await needBucket()).resumeMultipartUpload(key, uploadId).abort().catch(() => {});
}

/** The file as a stream, for the "Add video" job to download. */
export async function read(key: string) {
  const object = await (await needBucket()).get(key);
  return object ? { body: object.body as unknown as ReadableStream, size: object.size, type: object.httpMetadata?.contentType } : null;
}
