// Serves the setup of the GitHub App once, and rings the heart every hour.
// The page itself is static and does not pass through here.
import { DurableObject } from "cloudflare:workers";
import { claimApp, installUrl, manifest, OWNER, ring } from "./github.js";

/** Holds the app's key. It is written by the setup and read by the ring; no route returns it. */
export class Bell extends DurableObject {
  async claim(code) {
    const app = await claimApp(code);
    await this.ctx.storage.put("app", app);
    return app.slug;
  }

  async ring() {
    const app = await this.ctx.storage.get("app");
    if (!app) return "no app yet";
    await ring(app);
    return "rang";
  }
}

const bell = (env) => env.BELL.get(env.BELL.idFromName("bell"));

function page(body, status = 200) {
  return new Response(
    `<!doctype html><html lang="uk"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>g1f9e0: дзвінок</title>
<style>:root{color-scheme:light dark}body{font:17px/1.55 system-ui,sans-serif;max-width:36rem;margin:3rem auto;padding:0 1.25rem}button{font:inherit;padding:.6rem 1.2rem}</style>
${body}`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "referrer-policy": "strict-origin",
        "content-security-policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action https://github.com; frame-ancestors 'none'; base-uri 'none'",
      },
    },
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET") return new Response(null, { status: 405 });
    switch (url.pathname) {
      case "/bell": {
        const value = JSON.stringify(manifest(`https://${url.host}`)).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
        return page(`<h1>🔔 Дзвінок для серця</h1>
<p>Кнопка відкриє GitHub із заповненою формою. Застосунок зможе лише керувати запусками Actions, і лише в репі, яку ти обереш.</p>
<form action="https://github.com/settings/apps/new" method="post"><input type="hidden" name="manifest" value="${value}"><button>Створити застосунок</button></form>
<p>Працює тільки для акаунта ${OWNER}.</p>`);
      }
      case "/bell/created":
        try {
          const slug = await bell(env).claim(url.searchParams.get("code"));
          return new Response(null, {
            status: 302,
            headers: { location: installUrl(slug), "referrer-policy": "strict-origin", "cache-control": "no-store" },
          });
        } catch (error) {
          console.error("claim failed:", error.message);
          return page(`<h1>Не вийшло</h1><p>GitHub не віддав ключ або застосунок не підходить. <a href="/bell">Спробувати ще раз</a></p>`, 400);
        }
      case "/bell/installed":
        return page(`<h1>🫀 Готово</h1><p>Worker дзвонитиме щогодини о 17-й хвилині. <a href="/">До серця</a></p>`);
      default:
        return new Response("Not found", { status: 404 });
    }
  },

  async scheduled(_controller, env) {
    console.log("bell:", await bell(env).ring());
  },
};
