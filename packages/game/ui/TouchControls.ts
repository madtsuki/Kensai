import * as Phaser from "phaser";
import { joystickVector, touchInput, type TouchButton } from "../input/touch";
import { toggleFullscreen } from "./fullscreen";
import { getSettings, TOUCH_BUTTON_SIZE_TEXT } from "@kensai/settings/settings";
import { HUD_FONT_FAMILY, TOUCH_CONTROLS_STYLE } from "../config/ui";

/** Where a button sits, in multiples of the base button radius. */
type ButtonAnchor =
  | { readonly kind: "bottomRight"; readonly right: number; readonly bottom: number }
  /** A row at the bottom centre, clear of the HUD, minimap and thumbs. */
  | { readonly kind: "bottomCenter"; readonly offset: number; readonly bottom: number };

interface ButtonSpec {
  readonly id: TouchButton | "fullscreen";
  readonly label: string;
  /** Radius as a multiple of the base button size. */
  readonly size: number;
  readonly anchor: ButtonAnchor;
}

const BUTTONS: readonly ButtonSpec[] = [
  { id: "attack", label: "ATK", size: 1, anchor: { kind: "bottomRight", right: 1.6, bottom: 1.6 } },
  /** The capstone ability: hidden until the run learns one (setAbility). */
  { id: "secondary", label: "SKILL", size: 0.72, anchor: { kind: "bottomRight", right: 3.6, bottom: 1.1 } },
  { id: "dodge", label: "DODGE", size: 0.72, anchor: { kind: "bottomRight", right: 1.3, bottom: 3.5 } },
  { id: "interact", label: "USE", size: 0.6, anchor: { kind: "bottomRight", right: 3.3, bottom: 3 } },
  { id: "talents", label: "T", size: 0.45, anchor: { kind: "bottomCenter", offset: -1.2, bottom: 0.7 } },
  { id: "pause", label: "II", size: 0.45, anchor: { kind: "bottomCenter", offset: 0, bottom: 0.7 } },
  { id: "fullscreen", label: "[ ]", size: 0.45, anchor: { kind: "bottomCenter", offset: 1.2, bottom: 0.7 } },
];

/** Where a button sits; left-handed mirrors the right-hand cluster to the left edge. */
function anchorPosition(anchor: ButtonAnchor, base: number, width: number, height: number, leftHanded = false): { readonly x: number; readonly y: number } {
  switch (anchor.kind) {
    case "bottomRight":
      return { x: leftHanded ? anchor.right * base : width - anchor.right * base, y: height - anchor.bottom * base };
    case "bottomCenter":
      return { x: width / 2 + anchor.offset * base, y: height - anchor.bottom * base };
    default: {
      const exhaustiveCheck: never = anchor;
      throw new Error(`Unhandled anchor: ${String(exhaustiveCheck)}`);
    }
  }
}

/**
 * On-screen controls for phones and tablets: a floating joystick on the left
 * half, action buttons on the right. Sizes are set in CSS pixels so they stay
 * thumb-sized whatever the canvas scale. Writes into `touchInput`, which the
 * gameplay scene merges with keyboard and gamepad input.
 */
export class TouchControls {
  private readonly root: Phaser.GameObjects.Container;
  private readonly joystickBase: Phaser.GameObjects.Arc;
  private readonly joystickThumb: Phaser.GameObjects.Arc;
  private joystickZone: Phaser.GameObjects.Zone | null = null;
  private joystickPointerId: number | null = null;
  private joystickOrigin = { x: 0, y: 0 };
  private readonly buttonOwners = new Map<number, TouchButton>();
  private readonly buttonObjects: Array<{ readonly spec: ButtonSpec; readonly circle: Phaser.GameObjects.Arc; readonly text: Phaser.GameObjects.Text }> = [];

  constructor(private readonly scene: Phaser.Scene) {
    const style = TOUCH_CONTROLS_STYLE;
    scene.input.addPointer(3);
    this.root = scene.add.container(0, 0).setDepth(style.depth).setScrollFactor(0);
    this.joystickBase = scene.add.circle(0, 0, 10, style.fill, style.fillAlpha).setStrokeStyle(2, style.stroke, 0.6).setVisible(false);
    this.joystickThumb = scene.add.circle(0, 0, 10, style.stroke, 0.7).setVisible(false);
    this.root.add([this.joystickBase, this.joystickThumb]);

    for (const spec of BUTTONS) {
      const circle = scene.add.circle(0, 0, 10, style.fill, style.fillAlpha).setStrokeStyle(2, style.stroke, 0.8);
      const text = scene.add
        .text(0, 0, spec.label, { fontFamily: HUD_FONT_FAMILY, fontSize: "12px", color: style.labelColor })
        .setOrigin(0.5);
      if (spec.id === "fullscreen") {
        // Browsers allow fullscreen only from a gesture a touchstart does not count as: act on release.
        circle.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => toggleFullscreen(scene.scale));
        // iPhone Safari has no fullscreen for pages (Add to Home Screen instead): no dead button.
        if (!scene.scale.fullscreen.available) {
          circle.setVisible(false);
          text.setVisible(false);
        }
      } else {
        circle.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => this.onButtonDown(spec, pointer));
      }
      this.buttonObjects.push({ spec, circle, text });
      this.root.add([circle, text]);
    }
    this.setAbility(null);

    scene.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);
    touchInput.reset();
    touchInput.active = true;
    this.layout();
  }

  /** Game units per CSS pixel, so controls keep a physical size. */
  private unitsPerCssPixel(): number {
    return this.scene.scale.displayScale.x || 1;
  }

  layout(): void {
    const style = TOUCH_CONTROLS_STYLE;
    const settings = getSettings();
    const leftHanded = settings.touchLeftHanded;
    const unit = this.unitsPerCssPixel();
    const base = style.buttonRadiusCss * TOUCH_BUTTON_SIZE_TEXT[settings.touchButtonSize].scale * unit;
    const width = this.scene.scale.width;
    const height = this.scene.scale.height;

    for (const { spec, circle, text } of this.buttonObjects) {
      const radius = base * spec.size;
      const { x, y } = anchorPosition(spec.anchor, base, width, height, leftHanded);
      circle.setPosition(x, y).setRadius(radius);
      // Resize the hit area in place. removeInteractive() + setInteractive() would lose the
      // button: Phaser applies the removal on the next frame, after the new hit area is set,
      // so every button went dead after a resize (rotation, entering fullscreen).
      const hitArea: unknown = circle.input?.hitArea;
      if (hitArea instanceof Phaser.Geom.Circle) hitArea.setTo(radius, radius, radius);
      else circle.setInteractive(new Phaser.Geom.Circle(radius, radius, radius), Phaser.Geom.Circle.Contains);
      text.setPosition(x, y).setFontSize(Math.max(10, Math.round(radius * 0.42)));
    }

    const top = style.topReservedCss * unit;
    this.joystickZone?.destroy();
    // The joystick takes the side the buttons leave free.
    const zoneWidth = width * style.joystickZoneWidth;
    this.joystickZone = this.scene.add
      .zone(leftHanded ? width - zoneWidth : 0, top, zoneWidth, height - top)
      .setOrigin(0, 0)
      .setInteractive();
    this.joystickZone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, this.onJoystickDown, this);
    this.root.addAt(this.joystickZone, 0);
    this.joystickBase.setRadius(style.joystickRadiusCss * unit);
    this.joystickThumb.setRadius(style.joystickRadiusCss * unit * 0.45);
  }

  setVisible(visible: boolean): void {
    if (this.root.visible === visible) return;
    this.root.setVisible(visible);
    if (!visible) {
      this.joystickPointerId = null;
      this.buttonOwners.clear();
      touchInput.reset();
      this.joystickBase.setVisible(false);
      this.joystickThumb.setVisible(false);
    }
  }

  /** Show the ability button with its label, or hide it (no ability learned). */
  setAbility(label: string | null): void {
    const entry = this.buttonObjects.find((object) => object.spec.id === "secondary");
    if (entry === undefined) return;
    entry.circle.setVisible(label !== null);
    entry.text.setVisible(label !== null);
    if (label !== null) entry.text.setText(label);
  }

  /** Dim the ability button while it recharges (0 ready, 1 just used). */
  setAbilityCooldown(fraction: number): void {
    const entry = this.buttonObjects.find((object) => object.spec.id === "secondary");
    if (entry === undefined || !entry.circle.visible) return;
    const alpha = fraction > 0 ? 0.35 : 1;
    entry.circle.setAlpha(alpha);
    entry.text.setAlpha(alpha);
  }

  /** Centre of a button in page (CSS) coordinates, for tests. */
  buttonPagePosition(id: TouchButton): { readonly x: number; readonly y: number } | null {
    const entry = this.buttonObjects.find((object) => object.spec.id === id);
    if (entry === undefined) return null;
    const bounds = this.scene.scale.canvasBounds;
    const unit = this.unitsPerCssPixel();
    return { x: bounds.x + entry.circle.x / unit, y: bounds.y + entry.circle.y / unit };
  }

  private onButtonDown(spec: ButtonSpec, pointer: Phaser.Input.Pointer): void {
    if (spec.id === "fullscreen") return;
    this.buttonOwners.set(pointer.id, spec.id);
    touchInput.press(spec.id);
  }

  private onJoystickDown(pointer: Phaser.Input.Pointer): void {
    if (this.joystickPointerId !== null) return;
    this.joystickPointerId = pointer.id;
    this.joystickOrigin = { x: pointer.x, y: pointer.y };
    this.joystickBase.setPosition(pointer.x, pointer.y).setVisible(true);
    this.joystickThumb.setPosition(pointer.x, pointer.y).setVisible(true);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.joystickPointerId) return;
    const radius = TOUCH_CONTROLS_STYLE.joystickRadiusCss * this.unitsPerCssPixel();
    const vector = joystickVector(this.joystickOrigin, pointer, radius);
    touchInput.setMove(vector);
    this.joystickThumb.setPosition(this.joystickOrigin.x + vector.x * radius, this.joystickOrigin.y + vector.y * radius);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id === this.joystickPointerId) {
      this.joystickPointerId = null;
      touchInput.setMove({ x: 0, y: 0 });
      this.joystickBase.setVisible(false);
      this.joystickThumb.setVisible(false);
    }
    const button = this.buttonOwners.get(pointer.id);
    if (button !== undefined) {
      this.buttonOwners.delete(pointer.id);
      touchInput.release(button);
    }
  }

  destroy(): void {
    this.scene.input.off(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    this.scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);
    touchInput.reset();
    touchInput.active = false;
    this.root.destroy(true);
  }
}
