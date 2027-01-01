// The Worker's side of GitHub: it can ring the heart, and nothing else.
// No Cloudflare imports here, so Node can test it.

export const OWNER = "s0fractal";
export const OWNER_ID = 194916542;
export const REPO = "g1f9e0-life";
export const REPO_ID = 1023555365;
const WORKFLOW = "heartbeat.yml";
const API = "https://api.github.com";

/** What the app asks for. GitHub's smallest right that can start a workflow is actions: write. */
export function manifest(origin) {
  return {
    name: "g1f9e0-bell",
    url: origin,
    description: "Wakes the g1f9e0-life heartbeat.",
    public: false,
    hook_attributes: { url: `${origin}/bell`, active: false },
    redirect_url: `${origin}/bell/created`,
    setup_url: `${origin}/bell/installed`,
    default_permissions: { actions: "write" },
    default_events: [],
  };
}

/** The install page with the one repository already chosen. */
export function installUrl(slug) {
  return `https://github.com/apps/${slug}/installations/new/permissions` +
    `?suggested_target_id=${OWNER_ID}&repository_ids[]=${REPO_ID}`;
}

async function call(path, { method = "GET", token, body } = {}, fetcher = fetch) {
  const response = await fetcher(API + path, {
    method,
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": REPO,
      "x-github-api-version": "2022-11-28",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    ...(body && { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  // The path may hold a one-time code, so errors carry only the status.
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.status === 204 ? null : await response.json();
}

/**
 * Trades the one-time code for the app's id and key. Anyone can open the setup
 * address with a code of their own, so only an app owned by OWNER, with no more
 * than the expected right, is accepted.
 */
export async function claimApp(code, fetcher = fetch) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(code ?? "")) throw new Error("No usable code");
  const app = await call(`/app-manifests/${code}/conversions`, { method: "POST" }, fetcher);
  if (app.owner?.id !== OWNER_ID) throw new Error("The app belongs to another account");
  const extra = Object.entries(app.permissions ?? {})
    .filter(([name, level]) => !(name === "actions" || (name === "metadata" && level === "read")));
  if (extra.length) throw new Error("The app has more rights than it needs");
  return { id: app.id, slug: app.slug, pem: app.pem };
}

const base64url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** GitHub issues PKCS#1 keys and WebCrypto reads PKCS#8: the same key in one more envelope. */
function pkcs8(pem) {
  const key = Uint8Array.from(
    atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s/g, "")),
    (c) => c.charCodeAt(0),
  );
  const long = (n) => [0x82, n >> 8, n & 0xff];
  const rsa = [0x02, 1, 0, 0x30, 13, 6, 9, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 1, 1, 1, 5, 0];
  const octets = [0x04, ...long(key.length)];
  return Uint8Array.from([
    0x30, ...long(rsa.length + octets.length + key.length), ...rsa, ...octets, ...key,
  ]);
}

/** A token that proves to GitHub, for a few minutes, that the caller is the app. */
export async function appToken({ id, pem }, now = Date.now()) {
  const seconds = Math.floor(now / 1000);
  const text = (value) => base64url(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned = `${text({ alg: "RS256", typ: "JWT" })}.` +
    text({ iat: seconds - 60, exp: seconds + 300, iss: String(id) });
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("pkcs8", pkcs8(pem), algorithm, false, ["sign"]);
  const signature = await crypto.subtle.sign(algorithm, key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64url(new Uint8Array(signature))}`;
}

/** Starts the heartbeat workflow with a token that lives an hour and sees one repository. */
export async function ring(app, fetcher = fetch) {
  const token = await appToken(app);
  const repo = `/repos/${OWNER}/${REPO}`;
  const installation = await call(`${repo}/installation`, { token }, fetcher);
  const access = await call(`/app/installations/${installation.id}/access_tokens`, {
    method: "POST",
    token,
    body: { repository_ids: [REPO_ID], permissions: { actions: "write" } },
  }, fetcher);
  await call(`${repo}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: "POST",
    token: access.token,
    body: { ref: "main" },
  }, fetcher);
}
