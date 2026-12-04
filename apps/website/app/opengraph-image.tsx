import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/ogImage";

export const alt = "Kensai: a neon hack-and-slash dungeon crawler";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OpenGraphImage() {
  return renderOgImage({
    eyebrow: "HACK & SLASH",
    title: "KENSAI",
    subtitle: "Build your hero. Clear the dungeon. Beat the boss.",
    chips: ["FREE", "IN YOUR BROWSER", "DAILY RUN"],
    art: "home",
  });
}
