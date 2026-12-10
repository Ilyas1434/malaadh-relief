/**
 * The text of a file imported `with { turbopackModuleType: "raw" }`. Depending on where it is
 * imported, Turbopack hands over the string itself or a module object holding it.
 */
export function rawText(imported: unknown): string {
  const text = typeof imported === "string" ? imported : (imported as { default?: unknown } | null)?.default;
  if (typeof text !== "string" || !text) throw new Error("A raw import came back empty.");
  return text.trim();
}
