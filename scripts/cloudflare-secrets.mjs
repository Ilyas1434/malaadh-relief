// Reads and writes the live site's secret settings on Cloudflare, through Wrangler.
// Used by `pnpm admin:setup` and `pnpm givebutter:setup`. Values go to Wrangler on stdin,
// so they never appear in a command line, a file, or the shell history.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(root, "node_modules", ".bin", "wrangler");

const help =
  "Could not reach Cloudflare. Check that Node is 22.19 or newer (`node -v`), then run `npx wrangler login` and try again.";

/** Names of the secrets the live site has now. */
export function secretNames() {
  try {
    const out = execFileSync(wrangler, ["secret", "list", "--format", "json"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return new Set(JSON.parse(out).map((s) => s.name));
  } catch {
    throw new Error(help);
  }
}

/** Saves secrets on the live site. They take effect straight away; no republish needed. */
export function setSecrets(values) {
  try {
    execFileSync(wrangler, ["secret", "bulk"], { cwd: root, input: JSON.stringify(values), stdio: ["pipe", "ignore", "inherit"] });
  } catch {
    throw new Error(help);
  }
}
