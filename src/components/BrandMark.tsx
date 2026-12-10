// Bundled into the code as strings at build time: the site's server has no disk to read them from.
import layers from "../../public/brand/layers.json";
import calligraphy from "../../public/brand/calligraphy.svg";
import handLeft from "../../public/brand/hand-left.svg";
import handRight from "../../public/brand/hand-right.svg";
import { rawText as svg } from "@/lib/raw";

export type LayerBox = { x: number; y: number; w: number; h: number };
export type BrandLayers = {
  original: { w: number; h: number };
  layers: { calligraphy: LayerBox; "hand-left": LayerBox; "hand-right": LayerBox };
};

export function loadBrand() {
  return {
    layers: layers as BrandLayers,
    svgs: {
      calligraphy: svg(calligraphy),
      handLeft: svg(handLeft),
      handRight: svg(handRight),
    },
  };
}

/** Small inline calligraphy mark for nav/footer. Server-only. */
export function CalligraphyMark({ className = "" }: { className?: string }) {
  const mark = svg(calligraphy).replace("<svg", `<svg class="h-full w-auto" aria-hidden="true"`);
  return <span className={className} dangerouslySetInnerHTML={{ __html: mark }} />;
}
