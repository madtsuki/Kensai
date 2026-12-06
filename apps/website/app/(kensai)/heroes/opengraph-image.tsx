import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/ogImage";

export const alt = "Kensai heroes: Shadow Ninja and Hero";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OpenGraphImage() {
  return renderOgImage({
    eyebrow: "KENSAI",
    title: "HEROES",
    subtitle: "Two heroes, two talent paths each, one capstone ability per spec.",
    chips: ["TALENT TREES", "4 SPECS", "ABILITIES"],
    art: "heroes",
  });
}
