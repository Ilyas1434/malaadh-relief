import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Pages only change when the site is rebuilt (a push to main), so the prerendered pages
// are served straight from the build. Nothing is regenerated at request time.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
