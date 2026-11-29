# Loot v2: curated drops and Mythics

Status: implemented as a stack on PR #94 (gear drops in the dungeon): PR 1 curated drops and uniques, PR 2 Mythics, PR 3 codex and bragging. Open questions below list the defaults taken.

## Goals

1. **A set list of items.** Every item that can drop comes from a curated table: regular gear, plus hand-made named uniques. Where an item drops (which boss, how deep, which tier) is part of its definition.
2. **Mythics.** A rarity above legendary. Each Mythic has a fixed global supply (e.g. 10 copies ever), and each copy has a serial number ("#3 / 10"). Holding one is something you can show off.
3. **Accounts only.** Guests can't get Mythics. The rule lives in one place, so it can later cover all loot.
4. **Ownership can change.** A Mythic can leave its owner (salvage, account deletion, an admin revoking it), and the data model is ready for trading or a market later. Trading itself is out of scope.

## What stays the same

- Drops are rolled on the server from the secret loot seed (`lootSeedFor`). Granting happens on run submit, for floors whose boss clear was checkpointed. Dying loses the floor in progress.
- Flagged runs earn no loot. Shadowbanned players and flagged runs are voided through the existing 24-hour hold (`pending_rewards` pattern in `apps/website/lib/rewards.ts`).
- Website ↔ game parity: every new screen gets both sides, and `docs/PARITY.md` is updated in the same PR.

---

## PR 1: Curated drop table and named uniques

No database changes.

### Item definitions (`packages/game/shared/loot/catalog.ts`)

- Keep the current bases as the **regular** pool (common to legendary, rolled numbers).
- Add **named uniques**: a base with a fixed name, icon, flavor text, fixed stat lines with roll ranges and, for weapons and relics, a special effect (hooks, like relics today). Uniques are always legendary.
- Every definition gets drop rules:
  - `sources`: any enemy, elite rooms, or specific bosses (`"boss:red_samurai"`).
  - `minTier` and `minFloor`. Deep endless floors can hold their own uniques.
  - `weight`: how often it drops relative to the rest of its pool.

### Drop table (`packages/game/shared/loot/dropTable.ts`, new)

- `dropTableFor({ tier, floor, source })` returns the weighted entries that can drop there. `rollItem` in `rollDrops.ts` picks from it in place of "any slot, any base".
- Per slot, weights are normalized so every slot still drops about as often (keeps the current test).
- **Depth matters.** Within a tier's item level range, deeper floors roll higher (floors 1–3 the lower half, endless floors climbing to the top). This fixes floor 20 dropping the same item levels as floor 1.
- **Bosses have their own tables.** Each boss's guaranteed drop rolls from its table first, so "the Red Samurai drops Kagemaru" is real.

### Content and UI

- A first set of uniques: about 2 per slot, plus 1 per boss. Names, effects and art are a content pass; icons come from the asset pack or `scripts/generate-gear-icons.mjs`.
- The tooltip, Armory and profile card show the unique's name, its flavor text and "Drops from: Red Samurai".

### Tests

- Every definition parses, has an icon on disk (`assets.test.ts`) and is reachable from some source.
- Same seed gives the same drops. Bosses drop from their own table. Deeper floors raise the average item level.

---

## PR 2: Mythics

### Rarity

- `ItemRarity = Rarity | "mythic"`. Item rarity splits from augment rarity (`content/augments.ts` `RARITIES`), so augments never see "mythic".
- Mythics are named items (like uniques) with `supply` (the cap) and a stronger roll range. They get their own color token in `LOOT_STYLE` and a distinct world effect (animated halo, taller beam) and toast.

### Database (`packages/db/schema.ts`)

**`mythic_copies`** has one row per copy, created when a Mythic is added to the catalog (serials 1..supply):

| Column | Meaning |
|---|---|
| `mythic_id`, `serial` | Which copy (unique together) |
| `status` | `available` → `reserved` → `held` → `owned` (and back to `available` when released) |
| `user_id` | Reserved for or owned by (null while available) |
| `run_id`, `floor`, `drop_index` | The drop that reserved it |
| `player_item_id` | The owned item row (set when owned) |
| `reserved_until` | Expiry for an unfinished run's reservation |

**`mythic_events`** is append-only provenance: found, granted, voided, released, salvaged, revoked and, later, traded. This gives "previous owners" for free and is the base for trading.

**`player_items`** gets `mythic_copy_id` (nullable, unique) and `unique_id` (nullable).

### Flow

1. **Roll.** `rollRoomDrops` can produce a *Mythic candidate*: the roll includes a Mythic id and a fallback legendary, both from the seed, so the roll stays deterministic.
2. **Reserve on room enter** (checkpoint route), standard runs only:
   - If the player is a **guest** (or otherwise ineligible), use the fallback.
   - Otherwise reserve the lowest available serial in one statement:
     ```sql
     UPDATE mythic_copies SET status = 'reserved', user_id = …, run_id = …, reserved_until = now() + interval '3 hours'
     WHERE id = (SELECT id FROM mythic_copies
                 WHERE mythic_id = … AND (status = 'available' OR (status = 'reserved' AND reserved_until < now()))
                 ORDER BY serial LIMIT 1 FOR UPDATE SKIP LOCKED)
     RETURNING serial
     ```
     Two players can never get the same copy. If nothing is free, use the fallback.
   - The reply carries the Mythic with its serial ("#3 / 10"), so the player sees exactly what they found.
   - A resent enter checkpoint reads the existing reservation for (run, floor, drop) and never reserves twice.
3. **Bank on submit** (complete route). For each banked drop that reserved a copy, set the copy to `held` with `grant_at = now + 24h`. Drops on floors that didn't bank, rejected runs and flagged runs release their copies (`available`).
4. **Grant after the hold.** This joins the existing `settleDueRewards` on profile load: grant creates the `player_items` row and sets the copy to `owned`. A void (run flagged later, player shadowbanned) releases it. Players see "Mythic on hold: Kagemaru #3 / 10, yours in 23h".
5. **Stale reservations.** A reservation whose run never finished expires at `reserved_until` and is free to reserve again. The reserve query above already treats expired ones as free.

### Leaving an owner

| Event | Copy |
|---|---|
| Salvage (confirm dialog, large souls value) | Released to the supply |
| Account deleted | Released (done in the delete route before the cascade) |
| Admin flags the run or revokes the item | Released, logged as `revoked` |
| Trade or market (later) | Owner changes, logged as `traded`; serial kept |

Mythics never count toward the inventory cap and are never auto-salvaged by `planGrant`.

### Guest rule (one place)

`lootEligibility(user)` in `apps/website/lib/loot.ts` returns which loot a user can receive. Today: guests get regular and unique items but no Mythics. A `BALANCE.loot.guestLoot` setting (`"all" | "noMythics" | "none"`) makes "guests get no items at all" a one-line change later. Both the checkpoint route (reveal) and the complete route (grant) go through it, and guest-to-account transfer needs no special case.

### Client

- Item schemas carry `mythic: { id, serial, supply } | null`. The rarity is shown as a color everywhere items appear (`rarityTextColors`, `rarityColors`).
- `WorldItem`, `ItemTooltip`, `ItemToast`, Armory, profile `InventoryCard`, game over and floor-complete screens all show the serial.

### Tests

- Reservation is atomic (two concurrent reserves for the last copy: one wins), idempotent on retry, falls back when sold out, and refuses guests.
- Lifecycle: reserved → held → owned, plus every release path (death before the boss, flag, salvage, account delete, expiry).
- Supply is never exceeded: `owned + held + live reserved ≤ supply`.

---

## PR 3: Showing it off

- **Item codex:** every curated item, where it drops, and for Mythics the copies left ("7 / 10 claimed") and their holders with serials. Website page `/kensai/items` and an in-game Armory tab (parity).
- **Holder badge:** a Mythic marker next to the name on leaderboards and in the profile.
- **Announcements:** "Kensai_42 found Kagemaru #4 / 10" when a copy is granted (after the hold, so voided finds never appear). Shown as a feed on the website and as a ticker on the main menu, built from `mythic_events`.
- Names only show for verified accounts, like leaderboards.

## Later: trading and market

Not built now. The model is ready: ownership is one column on `mythic_copies` and `player_items`, and `mythic_events` records every move. A later design needs escrow, a cooldown after a trade, rules for whether regular items can trade, and fraud checks (shadowbanned players can't trade).

## Open questions

Defaults taken in the first implementation (easy to change): no seasons yet; guests get the legendary fallback silently; a shadowban voids Mythics on hold but not owned ones; three Mythics (Muramasa, Tengu Mask, Heart of Kensai) with 10 copies each; a 24-hour hold.

1. **Seasons.** Fixed supply means early players claim everything. Release Mythics in seasons (new set each season, old ones stay with their owners)?
2. **Guests and Mythics.** Silent fallback to a legendary, or tell them "A Mythic slipped away. Create an account to claim Mythics"? The message drives sign-ups but can feel bad.
3. **Shadowbanned holders.** Revoke owned Mythics on a shadowban, or only void pending ones?
4. **Supply per Mythic.** 10 each to start? How many Mythics in the first set?
5. **Hold length.** 24 hours, like exclusive unlocks?
