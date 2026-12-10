# @kensai/kensai

## 0.11.0

### Minor Changes

- [#157](https://github.com/madtsuki/Kensai/pull/157) [`cf3a9ce`](https://github.com/madtsuki/Kensai/commit/cf3a9ce746703b4ed9eef9263c424b2e055b3256) Thanks [@angelrdavila](https://github.com/angelrdavila)! - madtsuki is now Kensai's only account system. Sign in with madtsuki on the site, from the profile page or from the game's Records screen; guests keep their progress when they sign in. Email and password accounts, Google and Discord sign-in, password reset and email verification are gone, and accounts are never joined by email.
  
  Builds hosted elsewhere (itch.io, CrazyGames) sign in with a device code: the game shows a code, opens madtsuki.com/device and finishes on its own once the player approves. Leaderboards show every account's name, and admins are set with `pnpm admin:grant` instead of a seeded dev account.

## 0.10.4

### Patch Changes

- [#155](https://github.com/madtsuki/Kensai/pull/155) [`9561355`](https://github.com/madtsuki/Kensai/commit/95613551c5f541de4eb693d4f075ac2713e9a72d) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Bosses no longer attack while the game is paused or the talent tree is open. Everything in the room now freezes with the pause menu, the talent tree and the revive prompt: boss slams, delayed explosions and enemy attack timers included. Closing them picks every attack up where it stopped instead of firing it at once.

## 0.10.3

### Patch Changes

- [#142](https://github.com/angelrdavila/Kensai/pull/142) [`99c87d3`](https://github.com/angelrdavila/Kensai/commit/99c87d33bb5410bec0db7121b0ed4d99e2232a00) Thanks [@angelrdavila](https://github.com/angelrdavila)! - The game and its pages moved out from under `/kensai`: play at `/game`, and the About, Heroes, Items, Profile, Stats and Settings pages live at `/about`, `/heroes`, `/items`, `/profile`, `/stats` and `/settings`. Old `/kensai/...` links (and home-screen installs) redirect to the new addresses. The game's "Manage account" link opens `/profile`.

## 0.10.2

### Patch Changes

- [#139](https://github.com/angelrdavila/Kensai/pull/139) [`f7610c6`](https://github.com/angelrdavila/Kensai/commit/f7610c6b4b40829a79d31c49f3c4095459874f21) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Signed-in players no longer come back as a guest. A failed session check (slow server, dropped connection) used to sign the browser in as a new guest, replacing the account's session; now it is retried, the server refuses a guest sign-in on top of an account, and portal builds keep their saved session. Guests see "Sign in to your account" in the user menu instead of a Sign out that only made a new guest.

- [#141](https://github.com/angelrdavila/Kensai/pull/141) [`a3040de`](https://github.com/angelrdavila/Kensai/commit/a3040de0b8527513d5e54103f2f76d81f5ece2e2) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Security fixes. Dependencies are upgraded so every known advisory is closed (the shadcn CLI is no longer installed, vitest moves to v4). The server now refuses run logs that list a room twice, locks the player's profile while a run completes so a purchase made at the same moment is not refunded, gives no double souls on flagged runs, no longer names the failed check when it rejects a run, caps request body sizes and analytics props, and drops the run seed from the data export. Sign-in only returns to paths on this site, the dev admin is seeded only into a local database, and the debug error route is off in every production build. Checkpoints on floors 11 to 30 are accepted again, so deep endless runs stay ranked and bank their loot.

## 0.10.1

### Patch Changes

- [#134](https://github.com/angelrdavila/Kensai/pull/134) [`44b4162`](https://github.com/angelrdavila/Kensai/commit/44b41620a466970b406b4ec6661ee933859965ae) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Security sweep before wider play: Next.js 16.5 (fixes critical advisories), security headers on every page (clickjacking protection that still lets portals frame the game, nosniff, referrer and permissions policies, HSTS), a rate limit on settings saves with client-side debouncing, a short CDN cache on the public item codex, and `shadcn` moved to dev dependencies.

## 0.10.0

### Minor Changes

- [#133](https://github.com/angelrdavila/Kensai/pull/133) [`621d3ed`](https://github.com/angelrdavila/Kensai/commit/621d3ed141a0c216cb67c6f2487c61323b8e0e33) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Each hero keeps its own gear. The Armory and the profile page's inventory switch between your unlocked heroes (switching also selects that hero), and a run starts with the gear of the hero you play. Gear is saved to your account, so it follows you to other devices and browsers; gear you had equipped before carries over to every hero.

### Patch Changes

- [#131](https://github.com/angelrdavila/Kensai/pull/131) [`1939d7f`](https://github.com/angelrdavila/Kensai/commit/1939d7f8abdd18379560bf19f3e94968d39df1ce) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Fix runs wrongly flagged for medals: damage taken after a room is cleared no longer counts against that room's Untouchable medal, and the uniform-medals check ignores Double Slash and counts only cleared fighting rooms.

## 0.9.1

### Patch Changes

- [#129](https://github.com/angelrdavila/Kensai/pull/129) [`68685d9`](https://github.com/angelrdavila/Kensai/commit/68685d9e0f3bb8d81715e99bc56e1802ad02537b) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Show the game version in the main menu's bottom-right corner (web, itch.io and CrazyGames builds) in place of the Ninja Adventure credit; the game page no longer overlays it.

## 0.9.0

### Minor Changes

- [#125](https://github.com/angelrdavila/Kensai/pull/125) [`3bbc41a`](https://github.com/angelrdavila/Kensai/commit/3bbc41acd7c33ca1fee045fdab0179055bfef92f) Thanks [@angelrdavila](https://github.com/angelrdavila)! - The itch.io version now plays online: your souls, unlocks, gear, item drops, run history and settings are saved on the Kensai server, just like on the website. It still has no ads. If the server can't be reached, the game keeps working offline.
  
  **Upgrade:** set `KENSAI_API_BASE_URL` for itch builds too, and add `https://*.itch.zone` to `CORS_ALLOWED_ORIGINS`.

### Patch Changes

- [#123](https://github.com/angelrdavila/Kensai/pull/123) [`0691833`](https://github.com/angelrdavila/Kensai/commit/06918339360f599140e6446fb1776ad6fc47ab4d) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Changing the music volume in Settings or the pause menu now changes the music that is already playing, instead of only the next track.

## 0.8.1

### Patch Changes

- [#122](https://github.com/angelrdavila/Kensai/pull/122) [`6e78a26`](https://github.com/angelrdavila/Kensai/commit/6e78a262e96c0ee1f97e87afed5adac8c8ea0711) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Armory: items take clicks over their whole cell, hovering an item shows how its stats compare with the equipped one, and the bag's filter and sort are dropdowns. The profile page's inventory shows the same comparison and a filter dropdown.

- [#120](https://github.com/angelrdavila/Kensai/pull/120) [`4daebc2`](https://github.com/angelrdavila/Kensai/commit/4daebc298196def7c16d6c7296427f5f9cacf385) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Boss fights now play the more intense "Final Area" track instead of "Tension".

- [#119](https://github.com/angelrdavila/Kensai/pull/119) [`4d81ae2`](https://github.com/angelrdavila/Kensai/commit/4d81ae2b595cef754221203390b9f89f4a7c3abe) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Floor 3 (temple) rooms now draw their wall border; the walls were showing as random dungeon props.

## 0.8.0

### Minor Changes

- [#116](https://github.com/angelrdavila/Kensai/pull/116) [`cba105f`](https://github.com/angelrdavila/Kensai/commit/cba105fcb5ee27d90c867a98b9c570d66d60b2c8) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Treasure and shop rooms now have a fight: a bigger crowd than a combat room, with the doors left open. Their chest stays locked until every enemy in the room is dead (in shop rooms it appears when the room is cleared, next to the heal stand). Opening a chest drops gold, XP gems, hearts and, half the time, a piece of gear.

- [#118](https://github.com/angelrdavila/Kensai/pull/118) [`d495e50`](https://github.com/angelrdavila/Kensai/commit/d495e5009a882511edfba9358841a9d512d74f45) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Play-test feedback: the game keeps its run (paused) while you browse Heroes or Items; every key is shown, with "[F]" prompts over the portal, shop and locked chests; shop prices show clearly; brighter text; a moment of invulnerability when a room's enemies appear, and they never spawn on top of you; quicker, clearer item pickup; melee hits stagger enemies and cut their shots, and the combo finisher grants i-frames; slower talent progression; no one-tile pockets to get cornered in; enemies path around walls and chase in roles (direct, ambush, flank); dashes can no longer leave the room.

- [#115](https://github.com/angelrdavila/Kensai/pull/115) [`409faca`](https://github.com/angelrdavila/Kensai/commit/409faca1093517ae22bf23aa2fdc92aa78c1ca36) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Talent trees v2. Pick a spec for your hero in hero select: the Shadow Ninja plays Shadow (crits, bleeds, Shadow Clone) or Storm (extra throws, chains, Fan of Blades), the Hero plays Fury (bleeds, sustain, Whirlwind) or Iron (armor, thorns, Ground Slam). Level-ups give talent points, up to 20 a run, spent whenever you like with T: your spec opens tier by tier, the other path only its first two tiers. Tier III is an either/or choice, tier V is your ability on the secondary button. Augments are gone (their effects live in the trees now), and souls spent on augment unlocks are refunded. New ranged weapons (Bow, Longbow, Spirit Wand) for throwers, some armor adds max health, and deep endless floors are a little less spongy. The heroes page and the admin heroes page show both paths.

- [#114](https://github.com/angelrdavila/Kensai/pull/114) [`99e634d`](https://github.com/angelrdavila/Kensai/commit/99e634d83e7089d5da9fbf9a22fc267380e3ccc9) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Two heroes, one attack each, and augments paused. The Shadow Ninja now throws shurikens with the attack button and the Hero (brawler) only fights in melee; neither has a secondary ability. Cavegirl and Monk are hidden for now. Augment drafts no longer interrupt a run after rooms, chests and bosses, the shop sells only healing, and augment unlocks leave the souls shop while the game's build systems are reworked.

### Patch Changes

- [#117](https://github.com/angelrdavila/Kensai/pull/117) [`73031b2`](https://github.com/angelrdavila/Kensai/commit/73031b2340600007d331e73739e6d0e1cb407a64) Thanks [@angelrdavila](https://github.com/angelrdavila)! - Hero (the brawler) is sturdier and reaches further: 5 health (was 4), 25% armor (was 10%), and melee slashes reach about 25% further (finisher too).

## 0.7.0

### Minor Changes

- [#104](https://github.com/adavila0703/Kensai/pull/104) [`0988c8e`](https://github.com/adavila0703/Kensai/commit/0988c8e8305d883c63a046b45ed97f2e8e35b6bb) Thanks [@adavila0703](https://github.com/adavila0703)! - Open the Armory from the pause menu during a run. Once a floor's boss is cleared and its loot is banked, the banked items show in the bag and can be equipped right away for the rest of the run (they are still granted to your inventory when the run ends). Owned items can be swapped in too; daily runs stay gear-free. New `POST /api/runs/:id/equip` checks each change on the server, and the run keeps its strongest gear power for the cheat signals.

- [#111](https://github.com/adavila0703/Kensai/pull/111) [`df49e98`](https://github.com/adavila0703/Kensai/commit/df49e988c041591eca0f40d7ea2a64d42f21698e) Thanks [@adavila0703](https://github.com/adavila0703)! - Hide leaderboards for now: the main menu's Leaderboard entry, the game-over rank card, the home page high scores and the stats page boards are off behind `LEADERBOARDS_ENABLED`. The leaderboard code, API and data stay in place.

- [#107](https://github.com/adavila0703/Kensai/pull/107) [`cbd582f`](https://github.com/adavila0703/Kensai/commit/cbd582f7cc61ac98bad8e163010853cb62bf120f) Thanks [@adavila0703](https://github.com/adavila0703)! - Fighting rooms spawn their enemies at once when you walk in: clear them and the doors open, no more waves. At most 12 are alive at a time; on deep floors the rest step in as you kill.

### Patch Changes

- [#110](https://github.com/adavila0703/Kensai/pull/110) [`b675e07`](https://github.com/adavila0703/Kensai/commit/b675e07838df9fdaf891f3504e40c4ada0de8acc) Thanks [@adavila0703](https://github.com/adavila0703)! - Endless floors (past floor 3) now have fewer, tougher enemies instead of crowds, so deep floors no longer lag. Rooms stop growing after the campaign. Enemies and bosses hit harder right after floor 3, and that growth flattens deeper down. They also attack more often: up to 1.6× by floor 18, with the same wind-ups, so attacks are still easy to read. Enemy HP grows a little faster to make up for the smaller rooms. Projectiles and boss attacks now scale with depth too, not just contact damage. The campaign (floors 1 to 3) is unchanged.

- [#108](https://github.com/adavila0703/Kensai/pull/108) [`cd36165`](https://github.com/adavila0703/Kensai/commit/cd36165802de93cf343ce25edab3c7aa6117caca) Thanks [@adavila0703](https://github.com/adavila0703)! - Endless floors no longer turn enemies into damage sponges: enemy and boss HP grows 1% per floor past floor 3 instead of 12% (by floor 30, about 30× floor 1 instead of 485×). Contact damage on endless floors grows more slowly, so a full-defense build survives several hits deep down. Thorns, Volatile and damage-over-time effects now scale with enemy HP on endless floors. The campaign (floors 1 to 3) is unchanged.

- [#105](https://github.com/adavila0703/Kensai/pull/105) [`1acc45c`](https://github.com/adavila0703/Kensai/commit/1acc45c1e9f90d1543004f5020c181dd92dfc10e) Thanks [@adavila0703](https://github.com/adavila0703)! - Holding the left or right mouse button now keeps slashing or throwing, like holding the attack keys already did.

- [#109](https://github.com/adavila0703/Kensai/pull/109) [`d0a9369`](https://github.com/adavila0703/Kensai/commit/d0a93694a6d3bfdc38940786f5ce90de6fc323b0) Thanks [@adavila0703](https://github.com/adavila0703)! - Menu buttons (Play, hero pick, pause, shop and the rest) play a new confirm tone.

## 0.6.0

### Minor Changes

- [#94](https://github.com/adavila0703/Kensai/pull/94) [`9ad8723`](https://github.com/adavila0703/Kensai/commit/9ad8723568a501531183208a2e64f0ad97626584) Thanks [@adavila0703](https://github.com/adavila0703)! - Gear drops in the dungeon: any enemy can carry an item (a small chance, higher in elite rooms; the floor boss always drops one). It falls where the enemy dies, glows in its rarity color (a light beam for epic and legendary), shows its stats when you hover it or stand next to it, and is picked up by walking over it. Items still bank when the floor boss falls. The checkpoint API returns a room's drops when it is entered.

- [#94](https://github.com/adavila0703/Kensai/pull/94) [`c4d22e6`](https://github.com/adavila0703/Kensai/commit/c4d22e6bdc1a2bf00f51067ae17f2483587a1ac0) Thanks [@adavila0703](https://github.com/adavila0703)! - Item codex and Mythic bragging rights: a new Items page on the website and a Codex tab in the Armory list every named item and Mythic, where it drops and what it does, with each Mythic's copies claimed and who holds them by serial. The latest Mythic find shows on the main menu and the Items page, and leaderboards mark Mythic holders with ◆.

- [#94](https://github.com/adavila0703/Kensai/pull/94) [`7e2f5fd`](https://github.com/adavila0703/Kensai/commit/7e2f5fd8ddc911cb34965c387486876bf37dedb2) Thanks [@adavila0703](https://github.com/adavila0703)! - Mythics: a new rarity above legendary with a fixed supply. Each Mythic (Muramasa, Tengu Mask, Heart of Kensai) has 10 numbered copies; finding one claims the next free serial ("Muramasa [#3](https://github.com/adavila0703/Kensai/issues/3) / 10"), and once all are claimed it stops dropping. Mythics glow pink with a tall beam, are held for 24 hours before they are yours (flagged runs lose them), and salvaging one puts it back for someone else to find. Guests can't find Mythics: create an account to claim them. Mythics on hold show in the Armory, on the profile page and on the game over screen.

- [#94](https://github.com/adavila0703/Kensai/pull/94) [`bdf2a60`](https://github.com/adavila0703/Kensai/commit/bdf2a602fc4dbaa68b60fa78e41e2fa1ab25bc86) Thanks [@adavila0703](https://github.com/adavila0703)! - A curated drop table with named uniques: eight hand-made legendaries (Kagemaru, Stormcaller, Oni Kabuto, Shadow Gi, Dragon Claws, Wind Tabi, Slime Core, Eye of the Cyclop) with fixed stats, flavor text and, for most, a special effect. Each boss has a signature unique, some uniques only drop on deeper floors or higher tiers, and deeper floors now drop higher item levels. Tooltips, the Armory and the profile page show a unique's flavor and where it drops.

### Patch Changes

- [#93](https://github.com/adavila0703/Kensai/pull/93) [`75dd81c`](https://github.com/adavila0703/Kensai/commit/75dd81cac85c9653a47f1a98c3799ca4e0187dae) Thanks [@adavila0703](https://github.com/adavila0703)! - The heroes on the main menu no longer show through the Controls and Leaderboard windows; they stay behind every window opened from the menu.

## 0.5.0

### Minor Changes

- [#89](https://github.com/adavila0703/Kensai/pull/89) [`69c467f`](https://github.com/adavila0703/Kensai/commit/69c467f4bf22180e824fc83a65cdbb30dc5c04a0) Thanks [@adavila0703](https://github.com/adavila0703)! - Fullscreen from anywhere. A fullscreen button sits in the top-right corner of the main menu, every menu screen and the game over screen, and the pause menu has a Fullscreen entry, so mouse and keyboard players can switch too. On iPhones, where Safari has no fullscreen for web pages, the menu suggests Add to Home Screen: the website is now an installable app that opens straight into the game without the browser's bars, with a Kensai icon.

### Patch Changes

- [#89](https://github.com/adavila0703/Kensai/pull/89) [`f958717`](https://github.com/adavila0703/Kensai/commit/f958717fbd64b807716ded28a1d6a5c6b7e626c8) Thanks [@adavila0703](https://github.com/adavila0703)! - On phones, the on-screen buttons stopped responding after the screen resized (going fullscreen, rotating, the browser bar sliding away). They keep working now.

## 0.4.0

### Minor Changes

- [#84](https://github.com/adavila0703/Kensai/pull/84) [`474185f`](https://github.com/adavila0703/Kensai/commit/474185fa6c4db011d838e2c30913c50416240c5c) Thanks [@adavila0703](https://github.com/adavila0703)! - Armor: helmets, chests, gloves and boots drop alongside weapons and relics. The Armory and the profile page show a paper doll with every equipped slot; drag items onto their slots to equip them, filter and sort the bag.

- [#85](https://github.com/adavila0703/Kensai/pull/85) [`f456550`](https://github.com/adavila0703/Kensai/commit/f456550302fc000c95e0ff2e684e68cfc314604b) Thanks [@adavila0703](https://github.com/adavila0703)! - Kensai is readable on phones. Text in every menu, the HUD and in-run overlays is larger on phone screens, and the cards that hold it (talents, augment draft, hero select) grow to fit. The first tap goes fullscreen, and on the website the top bar steps aside over the game, so it uses the whole screen height. The tutorial describes the on-screen controls on touch devices.

- [#85](https://github.com/adavila0703/Kensai/pull/85) [`ee2dd7e`](https://github.com/adavila0703/Kensai/commit/ee2dd7e7a40acc22bd3cb4cdffaba62b03251b4d) Thanks [@adavila0703](https://github.com/adavila0703)! - Touch-friendly menus. On phones and tablets, Settings has a Touch controls tab (button size, left-handed layout with the joystick on the right) in place of key bindings, and the website's settings page has the same options. Buttons and tabs have bigger tap targets and widen to fit their text, the Controls screen lists the on-screen buttons, and the menu hints and tutorial describe taps instead of keys.

- [#80](https://github.com/adavila0703/Kensai/pull/80) [`765f9df`](https://github.com/adavila0703/Kensai/commit/765f9df9687a155a09b411ea031660876bbcdbab) Thanks [@adavila0703](https://github.com/adavila0703)! - Every screen now shares the neon look of the main menu, HUD and game over screen. Hero select, the Armory, Records and Settings sit on a calm neon grid with glowing titles, framed rows and neon buttons and tabs. In a run, the pause menu, augment draft, talent tree, floor-complete screen, controls, leaderboard, revive prompt and tutorial use the same glowing cards and buttons.

- [#83](https://github.com/adavila0703/Kensai/pull/83) [`33fc2a3`](https://github.com/adavila0703/Kensai/commit/33fc2a3ec64ac06183649dbf5d951afe768bd250) Thanks [@adavila0703](https://github.com/adavila0703)! - Talent trees get a new look: skill icons on a grid, arrows from each prerequisite, rank badges and a detail panel for the hovered talent. Hero select can preview each hero's tree, and the website has a new Heroes page with every hero's stats and talent tree.

### Patch Changes

- [#82](https://github.com/adavila0703/Kensai/pull/82) [`a0083f1`](https://github.com/adavila0703/Kensai/commit/a0083f1494b3a327582e033981868391c1f2439c) Thanks [@adavila0703](https://github.com/adavila0703)! - Medals and exclusives move from the Armory to a new Medals tab in Records.

- [#85](https://github.com/adavila0703/Kensai/pull/85) [`e2a5814`](https://github.com/adavila0703/Kensai/commit/e2a5814ef7351ff09a907b397410270bc6506fab) Thanks [@adavila0703](https://github.com/adavila0703)! - Faster start on phones and slow connections. The game reaches the menu after downloading the sound effects and the menu track only; each floor's music and the boss track load in the background when a run needs them, instead of every track up front. The neon backdrop behind the menus draws its static layers once instead of every frame.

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
