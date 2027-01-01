// Prints the message of the next heartbeat, or nothing when this height already has one.
// The workflow commits it.
import { execFileSync } from "node:child_process";
import { formatBeat, isNewMoment, parseBeat, settledBlock, wokenBy } from "./public/clock.js";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

// τ counts beats modulo 7. Only heartbeat commits count, so changing the code
// does not move it. The 1 is the repository's first commit, which the old
// counter included; keeping it leaves the sequence unbroken.
const beats = Number(git("rev-list", "--count", "--grep=^🫀 φ=", "HEAD"));
const last = parseBeat(git("log", "-1", "--format=%s", "--grep=^🫀 φ=.* h="));

const block = await settledBlock();
if (!block) console.error("No agreed block height: this beat goes without h.");
if (!isNewMoment(last?.h ?? null, block)) {
  console.error(`Height ${block.height} is not above the last beat's ${last.h}: no new beat.`);
} else {
  const phi = (Date.now() / 1000).toFixed(3);
  const by = wokenBy(process.env.GITHUB_EVENT_NAME, process.env.GITHUB_ACTOR);
  console.log(formatBeat({ phi, tau: (beats + 1) % 7, block, by }));
}
