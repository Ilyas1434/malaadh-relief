import { read } from "@/lib/admin/store";
import { linkOk } from "@/lib/admin/uploads";

/** The uploaded video, for the "Add video" job. Only through a signed link that has not expired. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const key = params.get("key") ?? "";
  if (!linkOk(key, Number(params.get("exp")), params.get("sig") ?? "")) return new Response("Not found.", { status: 404 });
  const file = await read(key);
  if (!file) return new Response("Not found.", { status: 404 });
  return new Response(file.body, {
    headers: {
      "content-type": file.type ?? "application/octet-stream",
      "content-length": String(file.size),
      "cache-control": "private, no-store",
    },
  });
}
