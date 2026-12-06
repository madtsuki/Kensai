import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/ogImage";

export const alt = "Kensai item codex: named uniques and Mythics";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OpenGraphImage() {
  return renderOgImage({
    eyebrow: "ITEM CODEX",
    title: "LOOT",
    subtitle: "Named uniques, boss drops and numbered Mythics with a fixed supply.",
    chips: ["6 GEAR SLOTS", "UNIQUES", "MYTHICS"],
    art: "items",
  });
}
