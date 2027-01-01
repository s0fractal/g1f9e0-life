// Which caller wakes the heart more surely, the Worker or GitHub's own schedule?
//
//   node two-callers/count.mjs collect > two-callers/data.json    after the window, in a full clone
//   node two-callers/count.mjs two-callers/data.json              the verdicts
//
// This file is named by its hash in a Warrant registration made before the
// data. Changing it breaks that link: a new rule is a new registration.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** UTC hours from `start` up to, and not including, `end`. */
export const WINDOW = { start: "2027-01-01T18:00:00Z", end: "2027-01-08T16:00:00Z" };
const RUNS = "https://api.github.com/repos/s0fractal/g1f9e0-life/actions/workflows/heartbeat.yml/runs";
const SETUP = [".github/workflows/heartbeat.yml", "worker", "wrangler.toml"];
const HOUR = 3600_000;

export const CALLERS = {
  worker: (run) => run.event === "workflow_dispatch" && run.actor === "g1f9e0-bell[bot]",
  github: (run) => run.event === "schedule",
};

const hourOf = (time) => Math.floor(Date.parse(time) / HOUR);

/**
 * An hour is kept by a caller when GitHub created at least one run for it in
 * that hour, on main. Runs are counted, not commits: the heart makes one beat
 * per height, so the second caller of an hour may leave no commit. How the run
 * ended does not matter either, because calling is all a caller does.
 */
export function missed(runs, caller, { start, end }) {
  const kept = new Set(
    runs.filter((r) => r.branch === "main" && CALLERS[caller](r)).map((r) => hourOf(r.created_at)),
  );
  const hours = [];
  for (let h = hourOf(start); h < hourOf(end); h++) if (!kept.has(h)) hours.push(h);
  return { hours: hourOf(end) - hourOf(start), missed: hours.length };
}

/** Why the count would not answer the question, or null. */
export function spoiled({ collected_at, total, runs }, { start, end }) {
  if (Date.parse(collected_at) < Date.parse(end)) return "collected before the window ended";
  if (runs.some((r) => hourOf(r.created_at) < hourOf(start) || hourOf(r.created_at) >= hourOf(end))) {
    return "runs from outside the window";
  }
  const numbers = runs.map((r) => r.number).sort((a, b) => a - b);
  if (numbers.length !== total || numbers.some((n, i) => i > 0 && n !== numbers[i - 1] + 1)) {
    return "runs are missing from the list";
  }
  if (new Set(runs.filter((r) => r.branch === "main").map((r) => r.setup)).size > 1) {
    return "the workflow or the Worker changed during the window";
  }
  return null;
}

/** H1: the Worker misses under 5% of the hours. H2: GitHub's schedule misses over 50%. */
export function verdicts(data, window = WINDOW) {
  const because = spoiled(data, window);
  const judge = (caller, holds) => {
    const count = missed(data.runs, caller, window);
    const verdict = because ? "inconclusive" : holds(count) ? "supported" : "contradicted";
    return { verdict, ...count, ...(because && { because }) };
  };
  return {
    H1: judge("worker", ({ hours, missed }) => missed * 100 < hours * 5),
    H2: judge("github", ({ hours, missed }) => missed * 100 > hours * 50),
  };
}

/** The setup each run started from, read from git: the same three paths, the same hash. */
function setupAt(sha) {
  return SETUP.map((path) =>
    execFileSync("git", ["rev-parse", `${sha}:${path}`], { encoding: "utf8" }).trim().slice(0, 12)
  ).join(" ");
}

export async function collect({ start, end }, setup = setupAt) {
  const last = new Date(Date.parse(end) - 1000).toISOString().replace(".000", "");
  const runs = [];
  let total = 0;
  for (let page = 1; page === 1 || runs.length < total; page++) {
    const response = await fetch(`${RUNS}?created=${start}..${last}&per_page=100&page=${page}`);
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
    const body = await response.json();
    total = body.total_count;
    if (body.workflow_runs.length === 0) break;
    for (const r of body.workflow_runs) {
      runs.push({
        number: r.run_number,
        event: r.event,
        actor: r.actor.login,
        branch: r.head_branch,
        created_at: r.created_at,
        setup: r.head_branch === "main" ? setup(r.head_sha) : null,
      });
    }
  }
  return { collected_at: new Date().toISOString(), total, runs };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [what] = process.argv.slice(2);
  const result = what === "collect" ? await collect(WINDOW) : verdicts(JSON.parse(readFileSync(what, "utf8")));
  console.log(JSON.stringify(result, null, 1));
}
