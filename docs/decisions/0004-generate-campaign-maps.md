# 0004: Generate campaign maps before play

Players get the same campaign without a map generator in the browser. [`tools/genlevels.cjs`](../../tools/genlevels.cjs) uses fixed seeds to build the maps. It writes [`levels.js`](../../levels.js), which ships with the game. A later run will overwrite any edit made only to `levels.js`.

For a planned campaign change, edit the generator. Run `node tools/genlevels.cjs` from the repository root. Review the change to `levels.js` and run `node tools/checklevels.cjs`. Include both the source change and its output in the pull request. For a check alone, run only the checker.

The generator uses `checkLevel` to reject a map that breaks its rules. If it cannot build a valid map, it stops before writing the file. The [level checker](../../tools/checklevels.cjs) reads the saved maps. It shares a [movement model](../../level-rules.js) with the editor, not with the generator. A route check does not test every jump or change to the terrain. Play the changed level too. See the [generator's first commit](https://github.com/ElCapStudios/ninja-master/commit/0a8f75a88641fe2115cde2fd874dc8a7e9d9ed92).
