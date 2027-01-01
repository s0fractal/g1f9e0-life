import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { appToken, claimApp, installUrl, OWNER_ID, ring } from "./github.js";

const keys = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs1", format: "pem" }, // The format GitHub issues
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const APP = { id: 7, slug: "g1f9e0-bell", pem: keys.privateKey };

function fake(answers) {
  const calls = [];
  const fetcher = (url, { method, headers, body }) => {
    const path = url.replace("https://api.github.com", "");
    calls.push({ path, method, auth: headers.authorization, body: body && JSON.parse(body) });
    const answer = answers(path);
    return Promise.resolve(
      answer === undefined
        ? { ok: false, status: 404 }
        : { ok: true, status: answer === null ? 204 : 200, json: () => Promise.resolve(answer) },
    );
  };
  return { fetcher, calls };
}

test("the token is signed by the app's key and expires", async () => {
  const [head, body, signature] = (await appToken(APP, 1_000_000_000)).split(".");
  const verify = createVerify("RSA-SHA256").update(`${head}.${body}`);
  assert.ok(verify.verify(keys.publicKey, signature, "base64url"));
  assert.deepEqual(JSON.parse(Buffer.from(body, "base64url")), { iat: 999940, exp: 1000300, iss: "7" });
});

test("only the owner's app with the one right is accepted", async () => {
  const good = {
    ...APP,
    owner: { id: OWNER_ID },
    permissions: { actions: "write", metadata: "read" },
    client_secret: "unused",
  };
  const claim = (app) => claimApp("abc123", fake(() => app).fetcher);
  assert.deepEqual(await claim(good), APP);
  await assert.rejects(claim({ ...good, owner: { id: 1 } }), /another account/);
  await assert.rejects(claim({ ...good, permissions: { contents: "write" } }), /more rights/);
  await assert.rejects(claimApp("../../user", fake(() => good).fetcher), /No usable code/);
  await assert.rejects(claimApp(null, fake(() => good).fetcher), /No usable code/);
});

test("ringing starts the heartbeat with a token for one repository", async () => {
  const { fetcher, calls } = fake((path) =>
    path.endsWith("/installation") ? { id: 42 } : path.endsWith("/access_tokens") ? { token: "short" } : null
  );
  await ring(APP, fetcher);
  assert.equal(calls[1].path, "/app/installations/42/access_tokens");
  assert.deepEqual(calls[1].body, { repository_ids: [1023555365], permissions: { actions: "write" } });
  assert.equal(calls[2].path, "/repos/s0fractal/g1f9e0-life/actions/workflows/heartbeat.yml/dispatches");
  assert.equal(calls[2].auth, "Bearer short");
  assert.deepEqual(calls[2].body, { ref: "main" });
});

test("a refusal is an error and never shows the code", async () => {
  await assert.rejects(claimApp("secretcode", fake(() => undefined).fetcher), (error) =>
    error.message === "GitHub answered 404");
});

test("the install page has the repository chosen", () => {
  assert.match(installUrl("x"), /apps\/x\/installations\/new\/permissions\?suggested_target_id=194916542&repository_ids\[\]=1023555365$/);
});
