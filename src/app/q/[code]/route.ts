import { CODE } from "@/lib/admin/stats";

/**
 * Where a printed QR code points. It opens the donate page and tells it which code was scanned:
 * `q` for this site's scan counts, and the utm_ tags so Givebutter records the code on any donation.
 */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const to = new URL("/donate", request.url);
  if (CODE.test(code)) {
    to.searchParams.set("q", code);
    to.searchParams.set("utm_source", "qr");
    to.searchParams.set("utm_medium", "print");
    to.searchParams.set("utm_campaign", code);
  }
  return Response.redirect(to, 307);
}
