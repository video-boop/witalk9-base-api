// WiTalk Console: a local web control panel for the WiTalk9 base.
// Serves one page and relays its requests to the base's HTTP API. No dependencies.
//
//   node server.mjs [--base 192.168.0.60] [--port 8090] [--listen 127.0.0.1] [--sim]
//
// --sim runs against a built-in simulated base, so you can try it with no hardware.

import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  IO,
  PACK_COUNT,
  WiTalkClient,
  gainBody,
  getPack,
  muteBody,
  locateBody,
  routeBody,
} from "../../integrations/companion/saramonic-witalk9/src/api.js";
import { SimBase } from "./sim.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = parseArgs(process.argv.slice(2));
const port = Number(args.port || 8090);
const listen = args.listen || "127.0.0.1";
const base = args.sim
  ? new SimBase()
  : new WiTalkClient(args.base || "192.168.0.60");
// Talk mode of each pack before it was muted, so unmute can restore it.
const talkModes = {};
const label = args.sim
  ? "simulated base"
  : `base at ${args.base || "192.168.0.60"}`;

// Never send the web password or serial number to the browser.
function publicState(s) {
  const out = structuredClone(s);
  if (out.network_param) {
    delete out.network_param.user_password;
    delete out.network_param.user_name;
  }
  if (out.information_param) delete out.information_param.sn;
  return out;
}

const actions = {
  // { io, value }
  async gain({ io, value }) {
    if (!IO[io]?.gain) throw httpError(400, `No gain control for '${io}'`);
    await base.post(gainBody(io, value));
  },
  // { io, group, on } — read fresh, change one flag, write the whole row back.
  async route({ io, group, on }) {
    if (!IO[io]) throw httpError(400, `Unknown input/output '${io}'`);
    const g = Number(group);
    if (!(g >= 1 && g <= 8)) throw httpError(400, "Group must be 1-8");
    await base.post(routeBody(await base.getState(), io, g, !!on));
  },
  // { io: '<io>' | 'all', on } — every group on or off for one input/output, or for all of them.
  async route_all({ io = "all", on }) {
    const keys = io === "all" ? Object.keys(IO) : [io];
    if (!keys.every((k) => IO[k]))
      throw httpError(400, `Unknown input/output '${io}'`);
    const body = {};
    for (const k of keys) {
      const { domain, flags } = IO[k];
      body[domain] = { ...(body[domain] || {}), [flags]: Array(8).fill(!!on) };
    }
    await base.post(body);
  },
  // { pack, muted }
  async mute({ pack, muted }) {
    const p = checkPack(pack);
    const state = await base.getState();
    if (getPack(state, p)?.pair_state !== 1)
      throw httpError(400, `Pack ${p} is not paired`);
    await base.post(muteBody(state, p, !!muted, talkModes));
  },
  // { pack, on }
  async locate({ pack, on = true }) {
    const p = checkPack(pack);
    await base.post(locateBody(p, on));
  },
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (
      req.method === "GET" &&
      (url.pathname === "/" || url.pathname === "/index.html")
    ) {
      return send(
        res,
        200,
        await fs.readFile(path.join(here, "index.html")),
        "text/html; charset=utf-8",
      );
    }
    if (req.method === "GET" && url.pathname === "/api/state") {
      const s = await base.getState();
      return sendJson(res, 200, {
        ok: true,
        source: label,
        state: publicState(s),
      });
    }
    const m = url.pathname.match(/^\/api\/(\w+)$/);
    if (req.method === "POST" && m && actions[m[1]]) {
      // Only accept requests from this page: blocks other websites from driving the base.
      if (req.headers["x-witalk-console"] !== "1")
        throw httpError(403, "Missing console header");
      await actions[m[1]](await readJson(req));
      const s = await base.getState();
      return sendJson(res, 200, {
        ok: true,
        source: label,
        state: publicState(s),
      });
    }
    sendJson(res, 404, { ok: false, error: "Not found" });
  } catch (e) {
    const status = e.status || 502;
    sendJson(res, status, {
      ok: false,
      error: status === 502 ? `Base: ${e.message}` : e.message,
    });
  }
});

server.listen(port, listen, () => {
  console.log(
    `WiTalk Console on http://${listen === "0.0.0.0" ? "localhost" : listen}:${port}  (${label})`,
  );
  if (listen !== "127.0.0.1" && listen !== "localhost") {
    console.log(
      "Warning: listening beyond this computer. Anyone who can reach this port can control the base.",
    );
  }
});

// ---------- helpers ----------

function checkPack(pack) {
  const p = Number(pack);
  if (!(Number.isInteger(p) && p >= 1 && p <= PACK_COUNT))
    throw httpError(400, `Pack must be 1-${PACK_COUNT}`);
  return p;
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function send(res, status, body, type) {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), "application/json");
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 64 * 1024) throw httpError(413, "Request too large");
  }
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    throw httpError(400, "Bad JSON");
  }
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else out[key] = argv[++i];
  }
  return out;
}
