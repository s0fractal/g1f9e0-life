# 🫀 g1f9e0-life

A heart that beats in git commits. It started in July 2025, and every beat is an empty commit in this history.

It is moving from symbols to computed time: a beat records one observed number, the height of a Bitcoin block, and everything else is computed from it.

## A beat

```
🫀 φ=1798818332.315 σ=9A4D0900 τ=1 h=982630 by=worker
```

- **h**: height of the newest block with six confirmations. Two public sources are asked; if they name different blocks, or neither answers, the beat goes without `h` and `σ`.
- **σ**: the last 8 hex digits of that block's hash, so anyone can check `h` against the chain.
- **φ**: Unix time on the machine that made the beat.
- **τ**: number of the beat modulo 7. It counts beats, so it cannot show a missed hour. `h` can.
- **by**: who woke the heart, taken from the GitHub run: `worker`, `cron` or `hand`.

One height gives at most one beat: a second wake-up at the same height does nothing.

Beats made before `h` existed have a random `σ`. They stay as they are.

## Computed, not stored

[`public/clock.js`](public/clock.js) holds all of it:

- **Angle**: `(h mod period) / period · 360°`, for a day (144 blocks), a difficulty epoch (2,016) and a halving (210,000). A new period gives an angle to every beat that has `h`.
- **Pressure**: blocks since the last beat, divided by 6. The heart is scheduled hourly, so 1 is on time and 7 means it slept.

GitHub may delay or drop scheduled runs, so the schedule is not a clock. The height shows how long the heart slept.

## Who wakes it

Two callers, both at minute 17 of every hour: a Cloudflare Worker (`worker/`) and, as a spare, GitHub's own schedule. Either one only says "look"; the workflow reads the height itself.

The Worker starts the workflow as a GitHub App that is installed on this repository alone and may only manage Actions runs. Its key was handed by GitHub straight to the Worker's storage and is not in this repository. To replace the app, open `https://g1f9e0.myc.md/bell`; only an app owned by s0fractal is accepted.

### Which caller is surer

Two expectations were signed before the data, as Warrant 3 records in `.warrant/`: over 166 hours, from 1 January 2027 18:00 UTC to 8 January 16:00 UTC, the Worker misses fewer than 5% of the hours, and GitHub's own schedule misses more than half. The rule and the count are in [`two-callers/count.mjs`](two-callers/count.mjs). Until the window ends, a change to `heartbeat.yml`, `worker/` or `wrangler.toml` on main makes the answer inconclusive. A verdict stands once another agent has reproduced it.

## Run it

```
deno run --allow-run=git --allow-net=mempool.space,blockstream.info life.ts
node beat.mjs    # prints the next beat, commits nothing
node --test
```

The page in `public/` is static and lives at https://g1f9e0.myc.md.

## The older layer

`consciousness-compiler.ts`, `consciousness.wat`, `executable-pulse.ts`, `resonance-network.ts`, `wasm-pulse.ts` and `wasm-simple.ts` are experiments from 2025. The heartbeat does not use them. `executable-pulse.ts` can run code taken from commit messages, so read a commit before you run it. Files already removed are in the git history.
