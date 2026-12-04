import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/ogImage";

export const alt = "Play Kensai: three floors, three bosses";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function OpenGraphImage() {
  return renderOgImage({
    eyebrow: "PLAY NOW",
    title: "KENSAI",
    subtitle: "Three floors. Three bosses. Then the endless dive.",
    chips: ["FREE", "NO DOWNLOAD", "TOUCH READY"],
    art: "game",
  });
}
