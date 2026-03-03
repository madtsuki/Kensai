# Spike: Character Animation Setup in Phaser 3

**Date:** 2025-03-03  
**Status:** Research Complete  
**Related:** Boy character, Ninja Adventure asset pack, `game/scenes/BootScene.ts`, `game/scenes/MainScene.ts`

---

## Problem Statement

The player character cycles through animation frames when standing still. Animations may not be set up correctly. We need to understand:

1. Why the character animates when idle (expected vs bug)
2. How to properly configure Phaser 3 character animations
3. How the Ninja Adventure asset pack structures its sprite sheets

---

## Research Findings

### 1. Phaser 3 Animation Basics

**Loading spritesheets:**
```javascript
this.load.spritesheet('key', 'path.png', { 
  frameWidth: 16, 
  frameHeight: 16 
});
```

**Creating animations:**
```javascript
this.anims.create({
  key: 'idle',
  frames: this.anims.generateFrameNumbers('texture-key', { start: 0, end: 3 }),
  frameRate: 8,
  repeat: -1,  // -1 = infinite loop
});
```

**Playing animations:**
```javascript
sprite.anims.play('idle', true);  // second param = ignoreIfPlaying
```

### 2. Critical: `ignoreIfPlaying` Parameter

**Source:** [Stack Overflow - Phaser anims.play second parameter](https://stackoverflow.com/questions/70975674/what-is-the-phaser-3-animation-managers-anims-play-second-parameter-for)

- **`anims.play(key, ignoreIfPlaying)`** – second param controls restart behavior
- **`ignoreIfPlaying: true`** – If the same animation is already playing, the call is **ignored**. Prevents animation from restarting every frame.
- **`ignoreIfPlaying: false`** (default) – Animation **restarts** even if already playing. Calling `play('idle')` every frame with `false` causes the animation to **reset to frame 0** each frame, making it appear stuck or jittery.

**Our current code:** We pass `true` for both idle and walk. This should be correct.

### 3. Idle Animation Behavior

**Expected:** When standing still, an "idle" animation typically **loops** (e.g., breathing, blinking, subtle movement). This is normal.

**If user wants static idle:** Use a single frame instead of an animation:
```javascript
// Option: No animation, just set frame
this.player.setFrame(0);
// Or create a 1-frame "animation"
this.anims.create({
  key: 'player-idle',
  frames: [{ key: 'player-idle', frame: 0 }],
  frameRate: 1,
  repeat: 0,
});
```

### 4. Ninja Adventure Asset Pack Structure

**Source:** [pixel-boy/NinjaAdventure](https://github.com/pixel-boy/NinjaAdventure), [itch.io pack page](https://pixel-boy.itch.io/ninja-adventure-asset-pack)

- **No official frame-index documentation** – Users report lack of docs for which frame = which animation
- **Godot example projects** exist (3.X, 4.X) – May contain frame layout info
- **Convention:** Many pixel-art packs use: row 0 = down, row 1 = up, row 2 = left, row 3 = right

**Boy SeparateAnim layout (from file dimensions):**

| File    | Size    | Frames (16×16) | Layout   |
|---------|---------|----------------|----------|
| Idle.png| 64×16   | 4              | 1 row    |
| Walk.png| 64×64   | 16             | 4×4 grid |
| Attack.png | 64×16 | 4           | 1 row    |
| Jump.png  | 64×16 | 4           | 1 row    |
| Dead.png  | 16×16 | 1           | 1 frame  |

**Walk.png 4×4 grid (typical convention):**
- Row 0 (frames 0–3): Walk down
- Row 1 (frames 4–7): Walk up
- Row 2 (frames 8–11): Walk left
- Row 3 (frames 12–15): Walk right

### 5. State Machine Pattern

**Source:** [GameDev Academy - State Machines in Phaser](https://gamedevacademy.org/how-to-use-state-machines-to-control-behavior-and-animations-in-phaser)

Best practice: Only switch animation when **state changes**, not every frame:

```javascript
// BAD: Plays every frame, can cause restarts if ignoreIfPlaying is false
if (isMoving) {
  sprite.anims.play('walk', true);
} else {
  sprite.anims.play('idle', true);
}

// BETTER: Only play when different from current
const targetAnim = isMoving ? 'walk' : 'idle';
if (sprite.anims.currentAnim?.key !== targetAnim) {
  sprite.anims.play(targetAnim, true);
}
```

### 6. Sprite vs Image

- **`Physics.Arcade.Image`** – No animation support
- **`Physics.Arcade.Sprite`** – Supports `anims.play()`, required for animated characters

---

## Current Implementation Analysis

| Aspect           | Current                         | Issue? |
|------------------|---------------------------------|--------|
| Sprite type      | `Physics.Arcade.Sprite`         | ✓ OK   |
| ignoreIfPlaying  | `true` for both idle/walk       | ✓ OK   |
| Idle animation   | 4 frames, repeat -1, 6 fps      | Loops (expected) |
| Walk animation   | Frames 0–3 only (first row)     | Missing directional walk |
| State check      | Plays every frame               | Could optimize with currentAnim check |

**"Cycling when standing still"** – Likely the **idle animation looping** (correct behavior). If the user wants a static pose, we need a single-frame idle.

---

## Recommendations

### Option A: Static Idle (No Animation When Still)

```javascript
// In update(), when not moving:
this.player.anims.stop();
this.player.setFrame(0);  // First frame of idle texture
```

### Option B: Slower/Subtle Idle

```javascript
this.anims.create({
  key: 'player-idle',
  frames: this.anims.generateFrameNumbers('player-idle', { start: 0, end: 3 }),
  frameRate: 3,  // Slower (was 6)
  repeat: -1,
});
```

### Option C: Directional Walk (Full Asset Usage)

Create 4 walk animations from Walk.png rows:

```javascript
// Walk down (row 0)
this.anims.create({
  key: 'player-walk-down',
  frames: this.anims.generateFrameNumbers('player-walk', { start: 0, end: 3 }),
  frameRate: 10,
  repeat: -1,
});
// Walk up (row 1)
this.anims.create({
  key: 'player-walk-up',
  frames: this.anims.generateFrameNumbers('player-walk', { start: 4, end: 7 }),
  frameRate: 10,
  repeat: -1,
});
// Walk left (row 2)
this.anims.create({
  key: 'player-walk-left',
  frames: this.anims.generateFrameNumbers('player-walk', { start: 8, end: 11 }),
  frameRate: 10,
  repeat: -1,
});
// Walk right (row 3) - or use walk-left + setFlipX(true)
this.anims.create({
  key: 'player-walk-right',
  frames: this.anims.generateFrameNumbers('player-walk', { start: 12, end: 15 }),
  frameRate: 10,
  repeat: -1,
});
```

Then in update, pick animation based on `vx`/`vy` direction.

### Option D: Only Play When Animation Changes

```javascript
const isMoving = vx !== 0 || vy !== 0;
const targetAnim = isMoving ? 'player-walk' : 'player-idle';
if (this.player.anims.currentAnim?.key !== targetAnim) {
  this.player.anims.play(targetAnim, true);
}
```

---

## Asset Inventory (Boy Character)

```
assets/Actor/Characters/Boy/
├── SpriteSheet.png      # Combined sheet (legacy)
├── Faceset.png          # Dialogue/UI
└── SeparateAnim/
    ├── Idle.png         # 64×16, 4 frames
    ├── Walk.png         # 64×64, 16 frames (4 directions × 4 frames)
    ├── Attack.png       # 64×16, 4 frames
    ├── Jump.png         # 64×16, 4 frames
    ├── Dead.png         # 16×16, 1 frame
    ├── Item.png         # 16×16, 1 frame
    ├── Special1.png     # 16×16, 1 frame
    └── Special2.png     # 16×16, 1 frame
```

---

## Implementation Checklist

- [ ] Decide: static idle vs looping idle
- [ ] Add `currentAnim?.key` check before `anims.play()` to avoid redundant calls
- [ ] Consider directional walk (4 animations from Walk.png rows)
- [ ] Add Attack animation for shoot action
- [ ] Verify frame layout by inspecting sprite sheets (or check Godot project)
- [ ] Document frame indices for each character in code or config

---

## References

- [Phaser 3 Animations](https://docs.phaser.io/phaser/concepts/animations)
- [Phaser anims.play ignoreIfPlaying](https://stackoverflow.com/questions/70975674/what-is-the-phaser-3-animation-managers-anims-play-second-parameter-for)
- [State Machines in Phaser](https://gamedevacademy.org/how-to-use-state-machines-to-control-behavior-and-animations-in-phaser)
- [Ninja Adventure Asset Pack](https://pixel-boy.itch.io/ninja-adventure-asset-pack)
- [pixel-boy/NinjaAdventure GitHub](https://github.com/pixel-boy/NinjaAdventure)
