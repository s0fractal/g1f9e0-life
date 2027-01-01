// Prints the message of the next heartbeat. The workflow commits it.
import { execFileSync } from "node:child_process";
import { formatBeat, settledBlock } from "./public/clock.js";

// τ counts beats modulo 7. Only heartbeat commits count, so changing the code
// does not move it. The 1 is the repository's first commit, which the old
// counter included; keeping it leaves the sequence unbroken.
const beats = Number(
  execFileSync("git", ["rev-list", "--count", "--grep=^🫀 φ=", "HEAD"], { encoding: "utf8" }),
);

const block = await settledBlock();
if (!block) console.error("No agreed block height: this beat goes without h.");
console.log(formatBeat({ phi: (Date.now() / 1000).toFixed(3), tau: (beats + 1) % 7, block }));
