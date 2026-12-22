# 0003: Keep saves in the browser

Use browser storage instead of player accounts. This lets a local copy keep progress without a network service. The cost is that saves do not follow the player to a different browser or site. Clearing site data removes them.

| Data | Storage key | Code |
| --- | --- | --- |
| Campaign progress, coins, gems and medals | `ninjaMasterSaveV2` | [`game.js`](../../game.js), `loadProgress` and `saveProgress` |
| Ninja look | `ninjaMasterLookV1` | [`customizer.js`](../../customizer.js) |
| Three editor drafts | `ninjaMasterLevelSlot1`, `ninjaMasterLevelSlot2`, `ninjaMasterLevelSlot3` | [`level-data.js`](../../level-data.js), `read` and `save` |
| Sound choice | `ninjaMasterSoundV1` | [`game.js`](../../game.js), `loadSound` and `setSound` |
| First game progress | `ninjaMasterSave` | [`v1/game.js`](../../v1/game.js) |

Keep these keys separate. Trying a draft must not unlock a campaign level or award coins. The [editor change](https://github.com/ElCapStudios/ninja-master/commit/893cab36848dd6b0437a99e369bd6335a8bfa295) and the [look picker change](https://github.com/ElCapStudios/ninja-master/commit/758bebf1f12001efe3e66a579c22113905df9e81) show these boundaries.
