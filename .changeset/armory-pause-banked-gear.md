---
"@kensai/kensai": minor
"@kensai/website": minor
---

Open the Armory from the pause menu during a run. Once a floor's boss is cleared and its loot is banked, the banked items show in the bag and can be equipped right away for the rest of the run (they are still granted to your inventory when the run ends). Owned items can be swapped in too; daily runs stay gear-free. New `POST /api/runs/:id/equip` checks each change on the server, and the run keeps its strongest gear power for the cheat signals.
