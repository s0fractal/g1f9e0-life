#!/usr/bin/env -S deno run --allow-run=git --allow-net=mempool.space,blockstream.info

/** Reads the heartbeats from this repository's history. `--json` prints all of them. */

import { angles, parseBeat, pressure, settledBlock } from "./public/clock.js";

export interface Beat {
  phi: number; // Unix time, seconds
  sigma: string | null; // End of the block hash; random before h existed
  tau: number | null; // Beat counter modulo 7
  h: number | null; // Block height; absent in beats from before 2027
  by: string | null; // Who woke it: worker, cron or hand
  commit: string;
}

export async function life(): Promise<Beat[]> {
  const { success, stdout, stderr } = await new Deno.Command("git", {
    args: ["log", "--reverse", "--format=%h %s"],
  }).output();
  if (!success) throw new Error(new TextDecoder().decode(stderr));
  return new TextDecoder().decode(stdout).split("\n").flatMap((line) => {
    const space = line.indexOf(" ");
    const beat = parseBeat(line.slice(space + 1));
    return beat ? [{ ...beat, commit: line.slice(0, space) }] : [];
  });
}

if (import.meta.main) {
  const beats = await life();
  if (Deno.args.includes("--json")) {
    console.log(JSON.stringify(beats, null, 2));
  } else {
    console.log(`${beats.length} beats, ${beats.filter((b) => b.h !== null).length} with a height\n`);
    for (let i = Math.max(1, beats.length - 10); i < beats.length; i++) {
      const [before, beat] = [beats[i - 1], beats[i]];
      const time = new Date(beat.phi * 1000).toISOString().slice(0, 16).replace("T", " ");
      const gap = before.h !== null && beat.h !== null
        ? `${beat.h - before.h} blocks`
        : `${((beat.phi - before.phi) / 3600).toFixed(1)} h`;
      console.log(`  ${beat.commit}  ${time}  h=${beat.h ?? "-"}  after ${gap}${beat.by ? `  by ${beat.by}` : ""}`);
    }
    const now = await settledBlock();
    const last = beats.at(-1);
    if (now) {
      const turned = Object.entries(angles(now.height)).map(([name, a]) => `${name} ${a.toFixed(1)}°`);
      console.log(`\nNow h=${now.height}: ${turned.join(", ")}`);
      if (last && last.h !== null) {
        console.log(`Pressure: ${pressure(last.h, now.height).toFixed(1)} beats since the last one`);
      }
    }
  }
}
