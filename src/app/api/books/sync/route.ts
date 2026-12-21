import { json } from "@/lib/admin/auth";
import { sameSecret } from "@/lib/books/key";
import { sync, type Mode } from "@/lib/books/sync";

/**
 * Brings the books up to date. Called once a day by the "Sync books" GitHub Action, which
 * holds the same BOOKS_SYNC_TOKEN as the site. `?mode=dry` reports what a run would file
 * without filing it, and `?mode=status` also lists the accounts in the books.
 */
export async function POST(request: Request) {
  const given = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!sameSecret(given, process.env.BOOKS_SYNC_TOKEN ?? "")) return json({ error: "Not allowed." }, 401);
  const asked = new URL(request.url).searchParams.get("mode");
  const mode: Mode = asked === "dry" || asked === "status" ? asked : "run";
  return json(await sync(mode));
}
