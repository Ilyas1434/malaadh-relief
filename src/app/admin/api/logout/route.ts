import { clearUnlockCookie, json, sameOrigin, sessionCookie } from "@/lib/admin/auth";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ error: "Not allowed." }, 403);
  const res = json({ ok: true });
  res.headers.append("set-cookie", sessionCookie("", 0));
  res.headers.append("set-cookie", clearUnlockCookie());
  return res;
}
