import assert from "node:assert/strict";
import test from "node:test";
import { missed, verdicts, WINDOW } from "./count.mjs";

const START = Date.parse(WINDOW.start);
const HOURS = 166;
const at = (hour, minute = 17) => new Date(START + hour * 3600_000 + minute * 60_000).toISOString();
const call = (caller, hour, minute) => ({
  event: caller === "worker" ? "workflow_dispatch" : "schedule",
  actor: caller === "worker" ? "g1f9e0-bell[bot]" : "s0fractal",
  branch: "main",
  created_at: at(hour, minute),
  setup: "same",
});

/** A week in which each caller skips its first hours. */
function week(workerMisses, githubMisses, change = (data) => data) {
  const runs = [];
  for (let h = 0; h < HOURS; h++) {
    if (h >= workerMisses) runs.push(call("worker", h));
    if (h >= githubMisses) runs.push(call("github", h, 40));
  }
  runs.forEach((run, i) => (run.number = 7900 + i));
  return change({ collected_at: "2027-01-08T16:10:00Z", total: runs.length, runs });
}
const states = (data) => Object.values(verdicts(data)).map((v) => v.verdict);

test("the thresholds fall where the registration says", () => {
  assert.equal(verdicts(week(0, 0)).H1.hours, HOURS);
  assert.deepEqual(states(week(8, 84)), ["supported", "supported"]);
  assert.deepEqual(states(week(9, 83)), ["contradicted", "contradicted"]);
});

test("an hour is kept once, by its own caller, on main", () => {
  const runs = [
    call("worker", 0, 0),
    call("worker", 0, 59),
    { ...call("worker", 1), actor: "s0fractal" },
    { ...call("worker", 2), branch: "trial" },
    call("github", 3),
  ];
  assert.equal(missed(runs, "worker", WINDOW).missed, HOURS - 1);
  assert.equal(missed(runs, "github", WINDOW).missed, HOURS - 1);
});

test("a spoiled count answers nothing", () => {
  const spoils = {
    "collected before": (d) => ({ ...d, collected_at: "2027-01-08T15:59:00Z" }),
    "outside": (d) => ({ ...d, runs: [{ ...d.runs[0], created_at: at(-1) }, ...d.runs.slice(1)] }),
    "missing": (d) => ({ ...d, total: d.total - 1, runs: d.runs.filter((_, i) => i !== 5) }),
    "missing from": (d) => ({ ...d, total: d.total + 1 }),
    "changed": (d) => ({ ...d, runs: d.runs.map((r, i) => (i === 9 ? { ...r, setup: "other" } : r)) }),
  };
  for (const [because, change] of Object.entries(spoils)) {
    const { H1, H2 } = verdicts(week(0, 100, change));
    assert.deepEqual([H1.verdict, H2.verdict], ["inconclusive", "inconclusive"], because);
    assert.match(H1.because, new RegExp(because));
  }
});
