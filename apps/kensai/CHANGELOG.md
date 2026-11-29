# @kensai/kensai

## 0.3.0

### Minor Changes

- [#70](https://github.com/adavila0703/Kensai/pull/70) [`bf26528`](https://github.com/adavila0703/Kensai/commit/bf265288507ae686a9050e64f40de2baa68d2d46) Thanks [@adavila0703](https://github.com/adavila0703)! - New Armory screen on the main menu: browse your loot, equip and salvage items, buy unlocks with souls, and track your medals and exclusive skins without leaving the game.

- [#70](https://github.com/adavila0703/Kensai/pull/70) [`d6b0c84`](https://github.com/adavila0703/Kensai/commit/d6b0c84b9e65a8d84b2b35f018e5bc0cbb44e931) Thanks [@adavila0703](https://github.com/adavila0703)! - New Records screen on the main menu: your lifetime totals, your last 25 runs, your account name (rename it in game) and a link to manage your account on the website.

- [#70](https://github.com/adavila0703/Kensai/pull/70) [`6880621`](https://github.com/adavila0703/Kensai/commit/688062154f342d3bd1c62945a57906d7db0de17f) Thanks [@adavila0703](https://github.com/adavila0703)! - Settings are now on the main menu, with every option from the website: audio, screen shake, high-contrast warnings, aim mode and key bindings. The in-game leaderboard gains a "Today" board, and the website leaderboard can switch difficulty tiers and marks runs that used a revive.

- [#70](https://github.com/adavila0703/Kensai/pull/70) [`bd20ee5`](https://github.com/adavila0703/Kensai/commit/bd20ee534fc8e2b9a38d45049bf1984c5d1c7e6f) Thanks [@adavila0703](https://github.com/adavila0703)! - New hero: the Monk, a martial artist with fast hands and feet who dodges constantly but has little health, leveling through his own Way of the Lotus talent tree. Unlock him for 80 souls. Four new enemies join the floors: the Snake (a fast biter), the Owl (fires three feathers in a fan), the Mole (a slow wind-up, then a long rush) and the Spirit (a slow ring of eight shots; find the gap).

- [#78](https://github.com/adavila0703/Kensai/pull/78) [`47c652a`](https://github.com/adavila0703/Kensai/commit/47c652a9aa430898d3c2c19cc3221711a7ad4699) Thanks [@adavila0703](https://github.com/adavila0703)! - Endless floors: beating the floor 3 boss is still a victory (tier unlock and victory bonus), but the run no longer ends there. The portal keeps going down, the floors cycle through the dungeon, cavern and temple again, and each one past floor 3 has tougher enemies, harder hits and bigger, more crowded rooms, up to floor 30. Floor 3 itself is harder too. Run history marks runs that beat the campaign with a star next to the floor they reached.
  
  The Red Samurai (floor 2) has fixed animations and a fighting style of his own: lunges that end in a burst of sword slashes, and walls of blades with a gap to slip through.
  
  Augment drafts no longer pick (or skip) by accident when they open in the middle of an attack: choices light up after a short moment and need a full click.
  
  Medals have art and pop up on the left of the screen. Level ups and talent points play a short ding, and the success jingle no longer repeats on every room clear and draft.
  
  New lifetime XP and account level on the profile page and in Records: every XP point you pick up counts, forever.
  
  Admins get an admin home page with headline numbers, the latest runs and a menu linking analytics and flags.

- [#77](https://github.com/adavila0703/Kensai/pull/77) [`060fded`](https://github.com/adavila0703/Kensai/commit/060fded0e675d463347c86aab4df37774d97b406) Thanks [@adavila0703](https://github.com/adavila0703)! - Revamped main menu, HUD and game over screen: a neon grid floor with drifting embers, a glowing title, your hero party on display, and a menu you can drive with the mouse, keyboard or gamepad. The in-run HUD, minimap and boss health bar share the same neon look, with a hero portrait, slanted health pips and stats that pop when they change. The game over screen glows red on death and gold on victory, with stat cards, a counting score, the loot you brought out and keyboard or gamepad buttons.

### Patch Changes

- [#76](https://github.com/adavila0703/Kensai/pull/76) [`d7b6890`](https://github.com/adavila0703/Kensai/commit/d7b68907b40c9af0f2b89d8f3177ce907793150c) Thanks [@adavila0703](https://github.com/adavila0703)! - Fix a crash when earning a medal after leaving the game page and coming back: the old game's HUD kept listening for medals and drew into a scene that no longer existed.

## 0.2.0

### Minor Changes

- [#56](https://github.com/adavila0703/Kensai/pull/56) [`fef68fb`](https://github.com/adavila0703/Kensai/commit/fef68fbcfb125736dede946378a9b72c44640fcf) Thanks [@adavila0703](https://github.com/adavila0703)! - New hero: Hero, a brawler with spiky hair and a gold headband. He's tough and hits hard but dodges slowly, and levels through his own Way of the Fist talent tree. Unlock him for 60 souls on the hero select screen.

- [#60](https://github.com/adavila0703/Kensai/pull/60) [`6a2de2e`](https://github.com/adavila0703/Kensai/commit/6a2de2ecf1e3391b19a20c7630f4737570f66021) Thanks [@adavila0703](https://github.com/adavila0703)! - Loot and difficulty tiers. Bosses drop weapons and relics on standard runs; a floor's drops are yours once you clear its boss, even if you die later. Equip a weapon (melee stats, slash colored by rarity) and a relic (a passive effect) at hero select. Win a run to unlock the next of five tiers: tougher enemies, higher item levels, rarer drops. Daily runs stay gear-free, and standard leaderboards are split by tier.

- [#51](https://github.com/adavila0703/Kensai/pull/51) [`5380d3e`](https://github.com/adavila0703/Kensai/commit/5380d3ed2af79f726392a8daf16100dbd3a6b511) Thanks [@adavila0703](https://github.com/adavila0703)! - Medals now stay with you: your profile shows a medal case with every medal you've earned. Two exclusive skins can't be bought with souls: the Masked Ninja (defeat a boss without taking damage) and the Lion Hunter (earn Untouchable 100 times). Exclusives arrive on your profile a day after you earn them.

- [#51](https://github.com/adavila0703/Kensai/pull/51) [`0b0f0eb`](https://github.com/adavila0703/Kensai/commit/0b0f0eb3b7e58de6162f4a5fffe3bbe00f7b9d08) Thanks [@adavila0703](https://github.com/adavila0703)! - Medals: earn Double, Triple and Quad Slash for quick kill chains, Rampage tiers for kills without getting hit, Untouchable and Flawless Boss for rooms cleared without damage, Last Breath and Shadow Strike. Each one pops up under the HUD with its own sound, and the floor-complete and game-over screens list what you earned.
