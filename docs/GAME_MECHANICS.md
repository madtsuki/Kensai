# Game Mechanics

## Current Prototype (Dot-Based)

| Entity | Representation | Behavior |
|--------|----------------|----------|
| **Player** | Green dot (16px) | WASD movement, faces mouse, shoots on click/SPACE |
| **Projectiles** | Red dots (6px) | Spawn at player, move toward mouse direction, destroy on hit or off-screen |
| **Enemies** | Blue dots (12px) | Spawn every 2s at random edge, move toward player, die on projectile hit |

## Constants (MainScene.ts)

| Constant | Value | Description |
|----------|-------|-------------|
| `W` | 480 | Game width |
| `H` | 680 | Game height |
| `PLAYER_SPEED` | 200 | Movement speed (px/s) |
| `PROJECTILE_SPEED` | 400 | Projectile speed (px/s) |
| `ENEMY_SPEED` | 80 | Enemy movement speed (px/s) |
| `ENEMY_SPAWN_INTERVAL` | 2000 | Milliseconds between enemy spawns |

## Input

- **WASD** – Move player (8-directional, normalized)
- **Mouse** – Aim direction (player rotation)
- **Left click** or **SPACE** – Shoot projectile toward mouse

## Physics

- **Arcade physics** – Simple velocity-based movement
- **Collisions** – `overlap(projectiles, enemies)` destroys both on hit
- **World bounds** – Player cannot leave the play area

## Scoring

- +10 points per enemy killed
