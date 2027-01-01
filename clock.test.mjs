import assert from "node:assert/strict";
import test from "node:test";
import { angle, angles, formatBeat, isNewMoment, parseBeat, pressure, settledBlock, wokenBy } from "./public/clock.js";

const HASH = "0000000000000000" + "ab".repeat(20) + "deadbeef";
const OTHER = "0000000000000000" + "cd".repeat(20) + "deadbeef";

/** Fake sources: { a: { tip, hash } }, where a missing source does not answer. */
function fake(sources) {
  const asked = [];
  const fetcher = (url) => {
    asked.push(url);
    const source = sources[url.split("/")[0]];
    if (!source) return Promise.reject(new Error("down"));
    const body = url.endsWith("/tip/height") ? source.tip : source.hash;
    return Promise.resolve({ ok: true, text: () => Promise.resolve(String(body)) });
  };
  return { fetcher, asked };
}

test("angles are computed from height alone", () => {
  assert.equal(angle(0, 144), 0);
  assert.equal(angle(36, 144), 90);
  assert.equal(angle(144, 144), 0);
  assert.equal(angle(6, 144), 15);
  assert.deepEqual(Object.keys(angles(982630)), ["day", "epoch", "halving"]);
});

test("pressure is 1 when a beat is on time", () => {
  assert.equal(pressure(100, 106), 1);
  assert.equal(pressure(100, 142), 7);
});

test("a beat survives writing and reading", () => {
  const text = formatBeat({ phi: "1798794900.382", tau: 1, block: { height: 982630, hash: HASH }, by: "cron" });
  assert.equal(text, "🫀 φ=1798794900.382 σ=DEADBEEF τ=1 h=982630 by=cron");
  assert.deepEqual(parseBeat(text), { phi: 1798794900.382, sigma: "DEADBEEF", tau: 1, h: 982630, by: "cron" });
});

test("old beats and beats without a block are read, and neither gets a height", () => {
  const old = parseBeat("🫀 φ=1798794900.382260185 σ=0DBA1E9D τ=0");
  assert.equal(old.sigma, "0DBA1E9D");
  assert.equal(old.h, null);
  const blind = formatBeat({ phi: "1", tau: 3, block: null });
  assert.equal(blind, "🫀 φ=1 τ=3");
  assert.equal(parseBeat(blind).h, null);
  assert.equal(parseBeat("🧬 G1F9E0 Life System"), null);
});

test("the height has six confirmations at the slower source", async () => {
  const { fetcher, asked } = fake({ a: { tip: 1000, hash: HASH }, b: { tip: 998, hash: HASH } });
  assert.deepEqual(await settledBlock(fetcher, ["a", "b"]), { height: 993, hash: HASH, sources: 2 });
  assert.ok(asked.includes("a/block-height/993"));
});

test("one source is enough, silence or disagreement is not", async () => {
  const one = fake({ b: { tip: 1000, hash: HASH } });
  assert.equal((await settledBlock(one.fetcher, ["a", "b"])).sources, 1);
  const none = fake({});
  assert.equal(await settledBlock(none.fetcher, ["a", "b"]), null);
  const split = fake({ a: { tip: 1000, hash: HASH }, b: { tip: 1000, hash: OTHER } });
  assert.equal(await settledBlock(split.fetcher, ["a", "b"]), null);
  const junk = fake({ a: { tip: "<html>", hash: HASH } });
  assert.equal(await settledBlock(junk.fetcher, ["a"]), null);
});

test("who woke the heart comes from the run", () => {
  assert.equal(wokenBy("schedule", "s0fractal"), "cron");
  assert.equal(wokenBy("workflow_dispatch", "g1f9e0-bell[bot]"), "worker");
  assert.equal(wokenBy("workflow_dispatch", "s0fractal"), "hand");
});

test("one height gives one beat", () => {
  assert.equal(isNewMoment(null, { height: 10 }), true);
  assert.equal(isNewMoment(10, { height: 11 }), true);
  assert.equal(isNewMoment(10, { height: 10 }), false);
  assert.equal(isNewMoment(10, { height: 9 }), false);
  assert.equal(isNewMoment(10, null), true);
});
