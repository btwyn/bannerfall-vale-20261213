# 🚩 BANNERFALL VALE — 8 chapters · 9 classes · 15 terrains · 18 skills · 16 foe types · 3 difficulties

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/btwyn/bannerfall-vale-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/btwyn/bannerfall-vale-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics campaign entered in the make.fun competition
[best-turn-based-tactics-game-20261213-1600](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600).

The Ashen King stole the Vale's throne. Nine named heroes — a banner lord,
a hill archer, an ember mage, a sky-rider and more — march through eight
chapters of meadows, river crossings, a forest ambush, desert, snow pass,
a fort defence at dusk, an ash wyrm's roost and the throne room itself to
take it back, tile by tile.

## How to play

- **Grid battles, 13×9** — click a hero, blue tiles show movement, red
  tiles show weapon range. Every attack opens a **damage forecast** first:
  damage × hits, hit %, crit % (×3), and the counterattack, with weapon
  triangle (sword > axe > lance > sword), terrain bonuses and double
  attacks (SPD difference ≥ 4) all priced in before you commit.
- **15 terrains with real rules** — forests hide (+2 DEF, +15 avoid, cost
  2), hills stretch ranged weapons to range 4, forts and the throne heal
  20% a turn, rivers and mountains stop ground units (flyers ignore
  them), ash burns, villages hand out gold and vulneraries when visited.
  A full legend sits beside the board.
- **9 classes, 18 cooldown skills** — Shield Wall, Pierce, Rally, Volley
  and Fireball (3×3 areas), Radiant Mend, Charge, Gale Wings (act, then
  move again), Poison Dart — and 9 more in enemy hands, including boss
  area attacks. Status effects (poison, burn, stun, shield, +ATK, slow)
  tick each turn and show as icons on units.
- **An enemy that thinks** — the AI scores every move with the same
  forecast you see: it takes kills, focus-fires the wounded, hunts your
  healer and mage, keeps ranged units at distance, heals its own, holds
  defensive ground, and arrives in scouted reinforcement waves. Toggle
  the **danger zone** (D) to see every tile it threatens.
- **A campaign around the battles** — 8 chapters with rout / boss / seize /
  defend objectives and story intros, a campaign map, and a camp between
  chapters: roster with levels and XP, deployment choices, and a shop
  (vulneraries, weapon forging +2 ATK per tier, stat tonics, phoenix
  draughts). Heroes level up with class growth rates.
- **Modes** — 3 difficulties (Story / Normal / Hardcore), Classic
  permadeath or Casual, seeded campaigns (seed shown in the HUD),
  localStorage save + records, and an itemised victory tally with score,
  S/A/B/C grade, level-up gains and an MVP.

**Controls:** mouse to select / move / attack (hover inspects any unit);
arrow keys move the cursor, `Enter` confirms, `Esc` cancels, `Tab` cycles
idle heroes, `E` ends the turn, `D` toggles the danger zone, `U` undoes a
move, `M` mutes, `H` opens the full how-to-play panel.

## What's inside

- **8 chapters** across 8 biomes with distinct maps, objectives and
  reinforcement waves; 4 named bosses (Ghor the Warlord, Vesskar the Frost
  Revenant, Cindermaw the Ash Wyrm, Malachar the Ashen King)
- **9 hero classes** with distinct move/range/stat lines and growth rates,
  **16 enemy types** (including flyers, healers, thieves and the bosses)
- **15 terrain types**, **18 skills**, 6 status effects, weapon triangle,
  counterattacks, crits, misses, undo-move, turn-order strip, battle log
- Bright storybook parchment art drawn entirely with CSS/emoji — cream
  panels, black header bar, red accents, green meadow board; no external
  assets, no network, no build step; WebAudio synth sound with mute

## Run it

```bash
node serve.ts        # then open http://localhost:8080
```

Requires Node 22+. The game itself is plain static files under `game/`
(`index.html` + `src/data.js` + `src/game.js` + `src/style.css`), so any
static file server works too.

Hand-in entry point (copies `game/` + `screenshots/` to the output directory
and writes `dossier.json` via the vendored make.fun library):

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```
