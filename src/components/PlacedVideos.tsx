import type { VideoRef } from "@/lib/content";
import type { PlaceId } from "@/lib/places";
import { videosAt } from "@/lib/videos";
import { Journey } from "./Journey";
import { VideoSlot } from "./VideoSlot";

/**
 * The videos Ryan picked for one spot on the site (set in the admin portal). With none
 * picked yet it shows `fallback`, or a "coming soon" placeholder.
 */
export function PlacedVideos({ place, fallback = null, label = "Video coming soon" }: { place: PlaceId; fallback?: VideoRef; label?: string }) {
  const list = videosAt(place);
  if (list.length > 0) return <Journey videos={list} />;
  return <VideoSlot video={fallback} ratio="9/16" label={label} />;
}
