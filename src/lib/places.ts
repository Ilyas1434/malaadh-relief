/**
 * The spots on the site where a video can be shown. Each video in videos.json lists the
 * spots it appears in (`places`), and Ryan picks them in the admin portal. A spot with
 * several videos plays them in one player, in the order of the video list.
 *
 * To add a spot: add it here, then render <PlacedVideos place="…" /> where it should go.
 */
export const places = [
  { id: "getting-there", label: "Sudan: Getting there", path: "/work/sudan" },
  { id: "orphan-care", label: "Orphan care", path: "/programs/orphan-care" },
  { id: "essential-goods", label: "Essential food supplies", path: "/programs/essential-goods" },
  { id: "medical-aid", label: "Medical aid", path: "/programs/medical-aid" },
  { id: "naloxone", label: "Sudan: Naloxone partnership", path: "/work/sudan" },
] as const;

export type PlaceId = (typeof places)[number]["id"];

export const PLACE_IDS: readonly string[] = places.map((p) => p.id);

export const isPlace = (id: unknown): id is PlaceId => typeof id === "string" && PLACE_IDS.includes(id);
