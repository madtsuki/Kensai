---
"@kensai/kensai": patch
"@kensai/website": patch
---

Fix a crash when earning a medal after leaving the game page and coming back: the old game's HUD kept listening for medals and drew into a scene that no longer existed.
