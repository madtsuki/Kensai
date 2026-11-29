---
"@kensai/kensai": patch
---

Faster start on phones and slow connections. The game reaches the menu after downloading the sound effects and the menu track only; each floor's music and the boss track load in the background when a run needs them, instead of every track up front. The neon backdrop behind the menus draws its static layers once instead of every frame.
