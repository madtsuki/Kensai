# Sprite Migration Guide

This guide explains how to replace the procedural dot textures with real sprites.

## Current Setup

The game uses **procedurally generated textures** in `BootScene.ts`:

- `player` – green circle
- `projectile` – red circle
- `enemy` – blue circle

These are created with `this.add.graphics()` → `fillCircle()` → `generateTexture()`.

## Step 1: Add Asset Directory

Create `apps/website/public/assets/` and place your sprite files:

```
public/
└── assets/
    ├── player.png          # or player.png, player.json for spritesheets
    ├── projectile.png
    └── enemy.png
```

Supported formats: PNG, JPG, WebP. For spritesheets: JSON (Texture Packer, etc.) + PNG.

## Step 2: Load Assets in BootScene

Replace the procedural texture generation with asset loading:

```typescript
// BootScene.ts
preload() {
  this.load.image("player", "/assets/player.png");
  this.load.image("projectile", "/assets/projectile.png");
  this.load.image("enemy", "/assets/enemy.png");
}

create() {
  // Remove the graphics-based texture generation
  // Assets are already loaded from preload
  this.scene.start("MainScene");
}
```

For spritesheets with animations:

```typescript
preload() {
  this.load.spritesheet("player", "/assets/player.png", {
    frameWidth: 32,
    frameHeight: 32,
  });
}

create() {
  this.anims.create({
    key: "walk",
    frames: this.anims.generateFrameNumbers("player", { start: 0, end: 3 }),
    frameRate: 10,
    repeat: -1,
  });
  this.scene.start("MainScene");
}
```

## Step 3: Update MainScene

If you switch from `add.image` to sprites with animations:

```typescript
// Instead of:
this.player = this.physics.add.image(W / 2, H / 2, "player");

// Use:
this.player = this.physics.add.sprite(W / 2, H / 2, "player");
this.player.play("walk");  // if using animations
```

The texture keys (`"player"`, `"projectile"`, `"enemy"`) stay the same; only the asset source changes.

## Step 4: Adjust Origins and Scale

Sprites may have different sizes. Adjust origin and scale as needed:

```typescript
this.player.setOrigin(0.5, 0.5);  // Center origin (default for circles)
this.player.setScale(0.5);        // Scale down if sprite is large
```

## Step 5: Sprite Direction

For top-down sprites that face a direction, rotation works the same. If your sprite art has a specific "up" direction, you may need to add an offset:

```typescript
this.player.setAngle(angle * (180 / Math.PI));  // If sprite faces right by default
```

## Checklist

- [ ] Create `apps/website/public/assets/` and add sprite files
- [ ] Add `preload()` to BootScene with `load.image()` or `load.spritesheet()`
- [ ] Remove procedural texture generation from BootScene `create()`
- [ ] Update MainScene if switching to `sprite` instead of `image`
- [ ] Add animations in BootScene if using spritesheets
- [ ] Adjust `setOrigin`, `setScale` for correct display
