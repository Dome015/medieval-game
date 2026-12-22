// Every test map's speed run, in a hidden Chrome. Needs Node 22+.
//   node dev/speed-run.mjs                  all of them
//   node dev/speed-run.mjs test-forest ...  some
//   node dev/speed-run.mjs --quick ...      a short look: nothing under 60 frames a second
// Ends with an error code if any map fails. CHROME=/path picks a browser.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ALL = ["prototype", "test-village", "test-wide", "test-forest", "test-town", "test-crowd", "test-everything"];
const quick = process.argv.includes("--quick"), named = process.argv.slice(2).filter((a) => a !== "--quick");
const maps = named.length ? named : ALL;
const chrome = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const page = new URL("../index.html", import.meta.url).href;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function run(map) {
  const port = 9400 + Math.floor(Math.random() * 500);
  const profile = mkdtempSync(join(tmpdir(), "speed-run-"));
  const browser = spawn(chrome, ["--headless=new", "--mute-audio", "--no-first-run", "--enable-gpu", "--ignore-gpu-blocklist",
    ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
    "--remote-debugging-port=" + port, "--user-data-dir=" + profile, "--window-size=1280,720", "about:blank"], { stdio: "ignore" });
  const gone = new Promise((done) => browser.once("exit", done));
  try {
    let tab;
    for (let i = 0; i < 80 && !tab; i++) {
      await sleep(150);
      try { tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch { /* not up yet */ }
    }
    if (!tab) throw new Error("the browser did not start");
    const socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((open, fail) => { socket.onopen = open; socket.onerror = fail; });
    let id = 0, crashed = false;
    const waiting = new Map(), errors = [];
    socket.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) waiting.get(d.id)?.(d);
      if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description);
      if (d.method === "Inspector.targetCrashed") crashed = true;
    };
    const send = (method, params = {}) => new Promise((done) => {
      waiting.set(++id, done);
      socket.send(JSON.stringify({ id, method, params }));
    });
    const ask = (expression) => Promise.race([
      send("Runtime.evaluate", { expression, returnByValue: true }).then((r) => r.result?.result?.value), sleep(60000)]);
    await send("Runtime.enable");
    await send("Inspector.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: `${page}?map=${map}&speedrun${quick ? "=quick" : ""}` });
    for (const start = Date.now(); Date.now() - start < 15 * 60000;) {
      await sleep(1000);
      if (crashed) throw new Error("the page crashed, most likely out of memory");
      if (errors.length) throw new Error(errors[0]);
      const result = await ask("window.__speedRun ? JSON.stringify(window.__speedRun) : ''");
      if (result) return JSON.parse(result);
    }
    throw new Error("still running after 15 minutes");
  } finally {
    browser.kill();
    await gone;
    // Chrome can still be writing its profile as it exits: tidying up
    // must not fail the map.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in tmp */ }
  }
}

let failed = 0;
for (const map of maps) {
  try {
    const result = await run(map);
    console.log(result.text + "\n");
    if (!result.pass) failed++;
  } catch (error) {
    console.log(map + "\nFAIL: " + error.message + "\n");
    failed++;
  }
}
console.log(failed ? `${failed} of ${maps.length} maps failed` : "all passed");
process.exit(failed ? 1 : 0);
