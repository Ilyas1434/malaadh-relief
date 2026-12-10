import { randomBytes } from "node:crypto";
import { json, sameOrigin, signedIn } from "@/lib/admin/auth";
import { abortUpload, finishUpload, remove, startUpload, uploadPart } from "@/lib/admin/store";
import { isUploadKey, MAX_PARTS, MAX_SIZE, PART, TYPES } from "@/lib/admin/uploads";

type Body =
  | { action: "start"; name?: unknown; size?: unknown; type?: unknown }
  | { action: "finish"; key?: unknown; uploadId?: unknown; parts?: unknown }
  | { action: "abort"; key?: unknown; uploadId?: unknown };

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length < 1024;

/**
 * Starts, finishes or cancels a video upload. The parts themselves arrive with PUT.
 * Only a signed-in visitor on the portal's own pages can upload, and only video files.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request) || !signedIn(request)) return json({ error: "Sign in first." }, 401);
  const body = (await request.json().catch(() => null)) as Body | null;
  try {
    if (body?.action === "start") {
      const size = Number(body.size);
      if (typeof body.type !== "string" || !TYPES.includes(body.type)) return json({ error: "Choose a video file (MP4, MOV or WebM)." }, 400);
      if (!(size > 0) || size > MAX_SIZE) return json({ error: "Videos can be up to 2 GB." }, 400);
      const name = (typeof body.name === "string" ? body.name : "").replace(/[^\w.-]+/g, "-").slice(-80) || "video.mp4";
      const key = `uploads/${randomBytes(4).toString("hex")}-${name}`;
      return json({ key, uploadId: await startUpload(key, body.type), partSize: PART });
    }
    if (body?.action === "finish") {
      if (!isUploadKey(body.key) || !isId(body.uploadId) || !Array.isArray(body.parts)) return json({ error: "Bad upload." }, 400);
      const parts = (body.parts as { partNumber?: unknown; etag?: unknown }[])
        .filter((p) => Number.isInteger(p?.partNumber) && typeof p?.etag === "string")
        .map((p) => ({ partNumber: p.partNumber as number, etag: p.etag as string }));
      if (!parts.length || parts.length > MAX_PARTS) return json({ error: "Bad upload." }, 400);
      const size = await finishUpload(body.key, body.uploadId, parts);
      if (size > MAX_SIZE) {
        await remove([body.key]);
        return json({ error: "Videos can be up to 2 GB." }, 400);
      }
      return json({ key: body.key });
    }
    if (body?.action === "abort") {
      if (isUploadKey(body.key) && isId(body.uploadId)) await abortUpload(body.key, body.uploadId);
      return json({ ok: true });
    }
    return json({ error: "Unknown request." }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Upload failed." }, 500);
  }
}

/** One part of a video: /admin/api/upload?key=…&uploadId=…&part=N, with the bytes as the body. */
export async function PUT(request: Request) {
  if (!sameOrigin(request) || !signedIn(request)) return json({ error: "Sign in first." }, 401);
  const params = new URL(request.url).searchParams;
  const key = params.get("key");
  const uploadId = params.get("uploadId");
  const part = Number(params.get("part"));
  if (!isUploadKey(key) || !isId(uploadId) || !Number.isInteger(part) || part < 1 || part > MAX_PARTS) return json({ error: "Bad upload." }, 400);
  if (Number(request.headers.get("content-length")) > PART) return json({ error: "Part too large." }, 413);
  try {
    const bytes = await request.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > PART) return json({ error: "Bad part." }, 400);
    const done = await uploadPart(key, uploadId, part, bytes);
    return json({ partNumber: done.partNumber, etag: done.etag });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Upload failed." }, 500);
  }
}
