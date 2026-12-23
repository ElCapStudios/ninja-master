# 0007: Let run levels break above the floor

Players wanted more to destroy. In a run level, [`terrain.js`](../../terrain.js) now protects only the map edges, the bedrock floor, and the tiles next to the start, flag, key, gems, doors, ladders, springs, spikes and lava. Everything else can break. Mazes keep their old footholds, because their routes need them.

Two things keep a level winnable. The ninja can climb one wall (hold toward it and hold jump), so a hole does not trap a player. The [generator](../../tools/genlevels.cjs) and the [level checker](../../tools/checklevels.cjs) remove every breakable tile, and run every chain of barrels and tanks, and then test that the flag, the gems and the key are still in reach.

The cost: the checker tests up to six barrels, tanks and falling blocks in a map, because it tries every combination. A player can still destroy a shortcut, for example a tower that made a jump easier. **RESTART LEVEL** on the pause screen puts the map back.
