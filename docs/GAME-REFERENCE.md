# Worlds, items and level tiles

## Find a world

Each world has six levels. Finish one to open the next. To open a world by code, select **WORLD CODE** on **WORLD MAP**. Enter the four letters, then select **GO**. A code opens levels. It does not transfer coins, gems or medals from another device.

| World | Code | Last level |
| --- | --- | --- |
| Green Woods | LEAF | Skull King |
| Frost Peak | SNOW | Frost Giant |
| Sand Tomb | SAND | Mummy Lord |
| Fire Keep | LAVA | Fire Dragon |
| Shadow Fort | DARK | Shadow Master |
| Sky Temple | WIND | Storm Bird |
| Deep Cave | GEMS | Crystal Queen |
| Iron Works | IRON | Iron Titan |

In a maze, yellow arrows point to the key. Green arrows point to the flag. Press H to hide or show them. To climb a wall, hold toward the wall and press jump again. In the [game code](../game.js), `WORLDS` lists the codes and `buildHint` sets the arrow target.

## Coins, gems and looks

Finish a campaign level to bank its coins. Each level has three gems. In **SHOP** on the world map, use coins for upgrades or gems for items such as the Ice Gun. Spending gems does not remove them from the level record. Each level has three medals: **NO HIT**, **ALL GEMS** and **ALL COINS**. See `SHOP` and `MEDAL_NAMES` in [`game.js`](../game.js).

Select **MY NINJA** on a menu or while paused. Choose colours and headwear. **Apply look** keeps the change. **Back** discards choices you have not applied. The [look picker](../customizer.js) does not change how the ninja moves.

## Ninjas, cages and power moves

A cage holds a ninja. Touch it, cut it or shoot it. The freed ninja takes over: you get its weapon with no ammo limit, three **POWER** moves and one heart. A weapon box still gives a different weapon for a short time. When its ammo is gone, your ninja's own weapon comes back.

| Name | Ninja | Weapon | Power move |
| --- | --- | --- | --- |
| Tomo (start) | Star Ninja | Ninja star | Shadow Dash |
| Bram | Blast Ninja | Shotgun | Big Blast |
| Rikka | Rocket Ninja | Rocket | Triple Rocket |
| Ember | Fire Ninja | Flame | Fire Ring |
| Lumi | Laser Ninja | Laser | Mega Beam |
| Haya | Wind Ninja | Boomerang | Boomerang Storm |
| Tama | Bomb Ninja | Bombs | Bomb Rain |
| Yuki (after you buy the Ice Gun) | Ice Ninja | Ice gun | Deep Freeze |

## Story

The Iron Titan and his Iron Clan took the ninjas of the Moon Dojo in cages to eight lands. Tomo was out, and is the only ninja left. Each world has a boss that guards the cages. The Shadow Master of world 5 was once a ninja of the dojo.

The words are in `STORY_INTRO`, `STORY_WORLDS` and `STORY_END` in [`game.js`](../game.js). Each freed ninja has a name (`who`) and a line (`says`) in `NINJAS`. A scene plays by itself one time. The browser keeps the list of seen scenes under the key `ninjaMasterStoryV1`, apart from the save.

A green banner is a checkpoint. It gives one heart, fills the power moves and saves your place. **TRY AGAIN** after a game over starts at the last banner. See `NINJAS`, `openCage` and `doPow` in [`game.js`](../game.js).

In a run level, all rock above the floor can break. Fire burns a rope bridge plank by plank. A fuel tank is a barrel with a bigger bang. A foe that drops a long way is hurt. Foot soldiers run at you when they see you, and run away from a bang.

## How the ground looks

A run level has hills and valleys, caves and forts. The road to a boss is the same, and it comes down to a flat pit where the boss waits. A maze room is a cave, with rock that hangs from the roof. The top three tiles of the ground are earth, and you can dig them. Under the earth is hard rock. A roof, a hut or a fort can always break. A building is drawn as brick.

Rock that can break looks like earth with small stones. Rock that cannot break is darker hard rock with long cracks. Ground gets darker the deeper it is. A broken block leaves a dark hole, so you see the inside of the hill.

Each world has its own plants and small things: grass, flowers and vines in Green Woods, snow and ice in Frost Peak, lamps in Shadow Fort, crystals in Deep Cave, steam vents and chains in Iron Works. They are only pictures. Grass bends when a ninja runs through it. See `drawRock`, `drawHole` and `drawGroundLife` in [`game.js`](../game.js).

## Make a level

1. Select **MAKE LEVEL**. Choose a tile and paint the grid. For keyboard input, focus the grid. Use the arrows to move and Space to paint. **Undo** restores the last edit.
2. Place one **Start** and one **Flag** on a floor or ladder. Keep them away from the top and side edges. Select **Test level**. If you see a path warning, adjust the level or select **Test anyway** to try the route yourself.
3. Select **EDIT LEVEL** to return to the draft. Choose one of the three device slots. Select **Save draft**. Check the save message before you close the page.

The [editor](../level-editor.js) uses a grid with 24 columns and 17 rows. Its [tile list and limits](../level-data.js) are separate from the campaign maps.

## Read a campaign map

Each character in a row of [`levels.js`](../levels.js) is one tile. Letter case matters.

| Tiles | Meaning |
| --- | --- |
| `P`, `F`, `k`, `+` | Start, flag, key, locked door |
| `.`, `#`, `%`, `/` | Air, ground, false wall, cracked rock |
| `=`, `\|`, `T` | Ledge, ladder, spring |
| `^`, `~`, `e`, `v` | Spikes, lava, barrel, falling block |
| `c`, `x`, `t`, `w`, `m` | Cage, checkpoint banner, fuel tank, rope bridge, foot soldier |
| `o`, `g`, `H`, `M`, `*`, `B`, `R` | Coin, gem, heart, extra heart capacity, star, jump boots, rapid fire |
| `1`, `2`, `3`, `4`, `5`, `6`, `7` | Shotgun, rocket, flame, laser, boomerang, bombs, ice gun |

For enemy and boss tiles, see `ENEMY_TYPES` and `BOSS_TYPES` in [`game.js`](../game.js). The [generator](../tools/genlevels.cjs) lists the allowed characters. To change a campaign level, follow the [map decision](decisions/0004-generate-campaign-maps.md).
