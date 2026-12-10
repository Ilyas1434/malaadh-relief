import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Video uploads from the admin portal.
 *
 * The browser sends the file to the admin store in parts of PART bytes, through
 * /admin/api/upload, so the site never holds a whole video in memory. The "Add video" job
 * on GitHub then downloads it from a link that only works for a few hours (`link`), and
 * the portal deletes the file once the job has finished.
 */

const MB = 1024 * 1024;
export const PART = 20 * MB;
export const MAX_SIZE = 2 * 1024 * MB;
export const MAX_PARTS = Math.ceil(MAX_SIZE / PART);
export const TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"];
const KEY = /^uploads\/[a-f0-9]{8}-[\w.-]{1,120}$/;
const LINK_HOURS = 3;

export const isUploadKey = (key: unknown): key is string => typeof key === "string" && KEY.test(key);

const sign = (key: string, exp: number) =>
  createHmac("sha256", process.env.ADMIN_SESSION_SECRET ?? "").update(`upload:${key}:${exp}`).digest("base64url");

/** A download link for the job. Anyone with it can fetch the file until it expires. */
export function link(origin: string, key: string) {
  const exp = Date.now() + LINK_HOURS * 3_600_000;
  return `${origin}/admin/api/upload/file?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sign(key, exp)}`;
}

export function linkOk(key: string, exp: number, sig: string) {
  if ((process.env.ADMIN_SESSION_SECRET ?? "").length < 32 || !isUploadKey(key) || !(exp > Date.now())) return false;
  const want = Buffer.from(sign(key, exp));
  const have = Buffer.from(sig);
  return want.length === have.length && timingSafeEqual(want, have);
}
