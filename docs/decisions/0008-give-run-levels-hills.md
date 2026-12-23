# 0008: Give run levels hills, caves and forts

Run levels were one flat floor, one screen tall. They looked like a test track. A run level is now 26 rows tall. The [generator](../../tools/genlevels.cjs) still makes each piece 17 rows tall, and `hillcat` puts each piece at its own height, so the ground goes up and down. New pieces are a cave (`segCave`) and a fort with two floors (`segFort`). Boss levels are 26 rows tall too. The road to a boss has hills and a fort or a cave, and it comes down to a flat pit where the boss waits. The pit, its gates and the flag are on the low ground, so the fight itself is not changed.

A maze keeps its rooms, doors and ladders. After the maze is built, `roughenMaze` makes each room a cave: rock hangs from the roof, fills the top corners, swells out of a wall and makes a low mound on the floor. It puts rock only into empty air, one room at a time. It takes a room's rock away again if any thing in the level can no longer be reached, or if a new trap appears.

This replaces the floor rule of [decision 0007](0007-break-runs-above-the-floor.md). In [`terrain.js`](../../terrain.js), the ground is the rock that stands on the bottom of the map. Its top three tiles can break. Under that it is hard rock. Rock that does not stand on the bottom (a roof, a hut, a fort) can always break.

The checks know that the ninja can climb a wall and dig with no limit. After a dig, the [level checker](../../tools/checklevels.cjs) lets its route finder climb walls and drop from edges (`climb` in [`level-rules.js`](../../level-rules.js)). It looks for traps only in the fully dug map, because a player in half-dug earth can dig on. The first route through an untouched level still uses no wall climb, so the plain route stays easy.

The cost: a player who digs away a hill must climb a wall to go on. A [game check](../../tools/checkgame.cjs) proves that the ninja climbs a nine-tile wall and gets on top of it.
