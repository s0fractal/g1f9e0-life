// Time as computation. One number is observed, the height of a Bitcoin block;
// every angle, gap and pressure is computed from it and never stored.
// This file runs unchanged in the browser, in Node and in Deno.

/** A block counts once it has this many confirmations, itself included. */
export const CONFIRMATIONS = 6;

/** The heart is scheduled once an hour, and an hour is about six blocks. */
export const BEAT_BLOCKS = 6;

/** Periods in blocks. Add one, and its angle exists for every beat that has h. */
export const PERIODS = { day: 144, epoch: 2016, halving: 210000 };

/** Two public sources with the same API. Neither is trusted alone when both answer. */
export const SOURCES = [
  "https://mempool.space/api",
  "https://blockstream.info/api",
];

/** Where height h stands inside a period, in degrees: 0 <= angle < 360. */
export function angle(h, period) {
  return ((h % period) / period) * 360;
}

export function angles(h) {
  return Object.fromEntries(
    Object.entries(PERIODS).map(([name, period]) => [name, angle(h, period)]),
  );
}

/** Pressure of time: blocks since the last beat, counted in scheduled beats. 1 is on time. */
export function pressure(fromHeight, toHeight) {
  return (toHeight - fromHeight) / BEAT_BLOCKS;
}

/** The last 8 hex digits of a block hash. The first ones are zeros for every block. */
export function sigmaOf(hash) {
  return hash.slice(-8).toUpperCase();
}

/** Without a block the beat still happens, and says nothing about height. */
export function formatBeat({ phi, tau, block, by }) {
  const beat = block
    ? `🫀 φ=${phi} σ=${sigmaOf(block.hash)} τ=${tau} h=${block.height}`
    : `🫀 φ=${phi} τ=${tau}`;
  return by ? `${beat} by=${by}` : beat;
}

/** Who woke the heart, from what GitHub says about the run and not from what the caller says. */
export function wokenBy(event, actor) {
  if (event === "schedule") return "cron";
  return actor?.endsWith("[bot]") ? "worker" : "hand";
}

/** Two wake-ups at one height are one moment, so the second makes no beat. */
export function isNewMoment(lastHeight, block) {
  return lastHeight === null || block === null || block.height > lastHeight;
}

/** Reads beats of every age. Before h existed, σ was random: it is evidence only next to h. */
export function parseBeat(message) {
  const line = message.split("\n", 1)[0];
  const phi = line.match(/^🫀 φ=(\d+(?:\.\d+)?)/u);
  if (!phi) return null;
  const sigma = line.match(/ σ=([0-9A-F]+)/);
  const tau = line.match(/ τ=(\d+)/);
  const h = line.match(/ h=(\d+)(?: |$)/);
  const by = line.match(/ by=([a-z]+)$/);
  return {
    phi: Number(phi[1]),
    sigma: sigma ? sigma[1] : null,
    tau: tau ? Number(tau[1]) : null,
    h: h ? Number(h[1]) : null,
    by: by ? by[1] : null,
  };
}

async function ask(url, fetcher) {
  const response = await fetcher(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.text()).trim();
}

/**
 * The newest block with six confirmations, as { height, hash, sources }.
 * Returns null when no source answers or when two sources name different blocks.
 */
export async function settledBlock(fetcher = fetch, sources = SOURCES) {
  const tips = (await Promise.allSettled(sources.map(async (source) => {
    const text = await ask(`${source}/blocks/tip/height`, fetcher);
    if (!/^\d+$/.test(text)) throw new Error(`${source}: not a height`);
    return { source, tip: Number(text) };
  }))).filter((r) => r.status === "fulfilled").map((r) => r.value);
  if (tips.length === 0) return null;

  const height = Math.min(...tips.map((t) => t.tip)) - (CONFIRMATIONS - 1);
  const hashes = (await Promise.allSettled(tips.map(async ({ source }) => {
    const hash = await ask(`${source}/block-height/${height}`, fetcher);
    if (!/^0{8}[0-9a-f]{56}$/.test(hash)) throw new Error(`${source}: not a block hash`);
    return hash;
  }))).filter((r) => r.status === "fulfilled").map((r) => r.value);
  if (hashes.length === 0 || new Set(hashes).size > 1) return null;
  return { height, hash: hashes[0], sources: hashes.length };
}
