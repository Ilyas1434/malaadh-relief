import { CODE } from "@/lib/admin/stats";

/** Where a printed QR code points. It opens the donate page and tells it which code was scanned. */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const to = new URL("/donate", request.url);
  if (CODE.test(code)) to.searchParams.set("q", code);
  return Response.redirect(to, 307);
}
