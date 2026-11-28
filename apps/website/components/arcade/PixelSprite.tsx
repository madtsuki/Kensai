import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

interface PixelSpriteProps {
  /** Image URL under /public. */
  readonly src: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frames: number;
  /** Frames run along "x" (boss strips) or "y" (hero sheets, one direction per column). */
  readonly axis?: "x" | "y";
  /** For "y" sheets: which column (direction) to play. 0 = facing down. */
  readonly column?: number;
  readonly scale?: number;
  readonly fps?: number;
  readonly label?: string;
  readonly className?: string;
}

interface SpriteStyle extends CSSProperties {
  "--sprite-animation": string;
  "--sprite-duration": string;
  "--sprite-frames": number;
  "--sprite-distance": string;
}

/** CSS-only animated sprite from a sheet in public/assets (no Phaser needed). */
export function PixelSprite({
  src,
  frameWidth,
  frameHeight,
  frames,
  axis = "x",
  column = 0,
  scale = 4,
  fps = 8,
  label,
  className,
}: PixelSpriteProps) {
  const width = frameWidth * scale;
  const height = frameHeight * scale;
  const distance = axis === "x" ? -width * frames : -height * frames;
  const columnOffset = axis === "y" ? -column * width : 0;

  const style: SpriteStyle = {
    width,
    height,
    backgroundImage: `url("${src}")`,
    backgroundSize: axis === "x" ? `${width * frames}px ${height}px` : `auto ${height * frames}px`,
    backgroundPositionX: columnOffset,
    backgroundPositionY: 0,
    "--sprite-animation": axis === "x" ? "sprite-x" : "sprite-y",
    "--sprite-duration": `${frames / fps}s`,
    "--sprite-frames": frames,
    "--sprite-distance": `${distance}px`,
  };

  return (
    <div
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("sprite-strip shrink-0", className)}
      style={style}
    />
  );
}
