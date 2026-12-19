[![make.fun — best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/Andy74453533/makefun-best-flight-game-20261219-1200/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/Andy74453533/makefun-best-flight-game-20261219-1200/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

# Arunika Air Post

Mail runs over the Ember Isles: a complete flight game in plain static
files (Canvas 2D, no library, no network). You fly a cream-and-teal mail
monoplane through a day's work in four legs, morning to dusk:

1. **The Ring Road** — thread five gold ring gates over Kala Verde.
2. **Lighthouse Mail** — drop the mail crate by parachute onto the marked
   circle beside the Tiga Batu lighthouse.
3. **The Eastern Clock** — race four checkpoints down the eastern chain
   against the clock.
4. **Home Before Dark** — land on the Arunika strip at dusk, gently,
   slowly and centred.

Throttle and turn discipline matter: steep banks bleed speed, slow flight
stalls, fuel burns faster at full throttle, and the hull remembers every
scrape. Park on the home strip mid-sortie and the crew refuels and
patches her up.

Entered in the make.fun bounty:
https://make.fun/bounty/best-flight-game-20261219-1200

## How to play

Serve the game folder and open it in a desktop browser:

```
node serve.ts
# then open http://localhost:8080
```

| Keys | Action |
| --- | --- |
| W / S | Throttle up / down |
| ↑ ↓ or I K | Pitch (stick forward / back) |
| ← → or A D | Bank left / right |
| Shift / Ctrl | Throttle fine trim |
| Space | Drop the mail crate |
| Mouse | Hold and steer toward the pointer |
| P or Esc | Pause |
| R | Restart the sortie |
| M | Mute / unmute |
| Enter | Start / confirm |

Instruments: airspeed and altitude tapes, compass ribbon with heading
readout, pitch ladder with flight-path marker, throttle/fuel/hull
gauges, and a chart of the Ember Isles with the next objective marked.

## Layout

- `game/` — the game itself: `index.html` plus ES modules in `game/src/`,
  one clear job each (flight model, terrain, world rendering, aircraft,
  instruments, missions, audio, screens, input, camera).
- `screenshots/` — real renders of the game in a browser.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to
  `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with the
  vendored make.fun library in `vendor/makefun-game.ts`.

All art and sound are generated in code; the archipelago is a seeded
heightfield, so the Ember Isles are the same on every visit.
