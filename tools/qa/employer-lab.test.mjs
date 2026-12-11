import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { classifyVoltageRms, inspectCan, projectCaseUrl, simulateEvening, waveform } from "../../assets/scripts/employer-lab.mjs";

test("case-study links resolve at both root and GitHub Pages subpath deployments", () => {
  assert.equal(projectCaseUrl("project-pico-2w-ee-lab-tool.html", "https://portfolio.example/assets/scripts/employer-lab.mjs?v=1"), "https://portfolio.example/pages/project-pico-2w-ee-lab-tool.html");
  assert.equal(projectCaseUrl("project-pico-2w-ee-lab-tool.html", "https://portfolio.example/signal-and-self/assets/scripts/employer-lab.mjs?v=1"), "https://portfolio.example/signal-and-self/pages/project-pico-2w-ee-lab-tool.html");
});

test("published Workshop bookmarks open the matching live bench and preserve referral tags", async () => {
  const homePage = await readFile(new URL("../../index.html", import.meta.url), "utf8");
  const [, script] = homePage.match(/<script id="legacy-workshop-links">([\s\S]*?)<\/script>/);
  const targets = { workshop: "", "project-aries": "aries", "project-pico": "pico",
    "project-microgrid": "microgrid", "project-quality": "quality", "project-can": "can" };
  for (const base of ["https://portfolio.example/", "https://portfolio.example/signal-and-self/"]) {
    for (const [bookmark, bench] of Object.entries(targets)) {
      const location = new URL(base + "index.html?from=github&unrelated=ignored#" + bookmark);
      const dataset = {};
      let redirected;
      location.replace = url => { redirected = url.href; };
      runInNewContext(script, { location, URL, URLSearchParams, document: { documentElement: { dataset } } });
      const expected = base + "workshop/?" + (bench ? `bench=${bench}&` : "") + "from=github";
      assert.equal(redirected, expected);
      assert.equal(dataset.workshopHandoff, "true");
    }
  }
  assert.match(homePage, /<header class="featured-heading" id="projects">/);
});

test("microgrid lab matches the live portfolio demo model for supported inputs", async () => {
  const source = await readFile(new URL("../../assets/scripts/engineering-demo.mjs", import.meta.url), "utf8");
  const start = source.indexOf("export function simulateEvening(");
  const end = source.indexOf("\nconst defaultOrder", start);
  assert.ok(start >= 0 && end > start, "live demo fixture should keep its exported simulator before page setup");
  const fixture = source.slice(0, end).replace("export function simulateEvening", "function simulateEvening");
  const encoded = Buffer.from(`${fixture}\nexport { simulateEvening };`, "utf8").toString("base64");
  const loaded = await import(`data:text/javascript;base64,${encoded}`);
  for (const charge of [15, 35, 70, 100]) {
    for (const grid of [false, true]) {
      assert.deepEqual(simulateEvening(charge, grid), loaded.simulateEvening(charge, grid), `${charge}% charge, grid=${grid}`);
    }
  }
});

test("microgrid dispatch preserves interval and energy accounting", () => {
  const rows = simulateEvening(70, false);
  assert.equal(rows.length, 8);
  assert.deepEqual(rows.map(row => row.minute), [1020, 1035, 1050, 1065, 1080, 1095, 1110, 1125]);
  for (const row of rows) {
    assert.ok(row.unserved >= 0);
    assert.ok(row.battery <= 5);
    assert.ok(row.charge >= 0.15);
    assert.ok(Math.abs(row.demand - row.solar - row.battery - row.grid - row.unserved) < 1e-10);
  }
});

test("microgrid controls scale the same profile while preserving bounded dispatch", () => {
  const rows = simulateEvening(55, false, 125, 0);
  assert.equal(rows.length, 8);
  for (const row of rows) {
    assert.ok(row.demand >= 7.5);
    assert.equal(row.solar, 0);
    assert.ok(row.grid >= 0);
    assert.ok(row.battery >= 0 && row.battery <= 5);
    assert.ok(row.unserved >= 0);
    assert.ok(Math.abs(row.demand - row.solar - row.battery - row.grid - row.unserved) < 1e-10);
  }
  const scaledSolar = simulateEvening(100, true, 100, 0);
  assert.ok(scaledSolar.every(row => row.grid >= 0));
});

test("power-quality examples distinguish synthetic sag from nominal", () => {
  const sag = waveform("sag");
  const nominal = waveform("nominal");
  const swell = waveform("swell");
  const voltageRms = points => Math.sqrt(points.reduce((sum, sample) => sum + sample.voltage ** 2, 0) / points.length);
  assert.equal(sag.length, 96);
  assert.ok(Math.abs(voltageRms(sag) - 96) < 1e-10);
  assert.ok(Math.abs(voltageRms(nominal) - 120) < 1e-10);
  assert.ok(Math.abs(voltageRms(swell) - 144) < 1e-10);
  assert.equal(classifyVoltageRms(107.99), "voltage sag");
  assert.equal(classifyVoltageRms(108), "normal");
  assert.equal(classifyVoltageRms(132), "normal");
  assert.equal(classifyVoltageRms(132.01), "voltage swell");
  assert.equal(classifyVoltageRms(voltageRms(sag)), "voltage sag");
  assert.equal(classifyVoltageRms(voltageRms(swell)), "voltage swell");
  assert.ok(sag.every(sample => Number.isFinite(sample.current)));
});

test("CAN baseline has no synthetic rule violations and burst explains its anomalies", () => {
  const baseline = [
    { id: "0x120", ms: 0, counter: 0, payload: "10 22 30 40" },
    { id: "0x121", ms: 20, counter: 0, payload: "11 23 31 41" },
    { id: "0x120", ms: 40, counter: 1, payload: "12 24 32 42" },
    { id: "0x121", ms: 60, counter: 1, payload: "13 25 33 43" },
  ];
  const anomalous = [...baseline,
    { id: "0x7FF", ms: 61, counter: 9, payload: "FF FF FF FF" },
    { id: "0x7FF", ms: 62, counter: 9, payload: "FF FF FF FF" },
  ];
  assert.deepEqual(inspectCan(baseline), []);
  const findings = inspectCan(anomalous).join(" ");
  assert.match(findings, /outside the synthetic allowlist/);
  assert.match(findings, /below the synthetic 5 ms rate floor/);
  assert.match(findings, /payload byte exceeds the synthetic 200 limit/);
  assert.match(findings, /rolling counter 9 does not match expected 10/);
});

test("lab runtime contains no storage, identity, network, or auto-play side effects", async () => {
  const source = await readFile(new URL("../../assets/scripts/employer-lab.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /localStorage|sessionStorage|fetch\s*\(|XMLHttpRequest|WebSocket/);
  assert.doesNotMatch(source, /\.play\s*\(/);
  assert.match(source, /button\.dataset\.labOpen/);
  assert.match(source, /function showDebrief\(/);
  assert.match(source, /aria-hidden.: \"true\"/);
  assert.match(source, /https:\/\/github\.com\/Mini34\/pico-2w-power-transient-analyzer#verified-example-results/);
  for (const id of ["pico", "microgrid", "quality", "can", "aries", "trailhead"]) assert.match(source, new RegExp(`${id}: \\{ title:`));
  for (const id of ["aries", "trailhead"]) {
    const experiment = await readFile(new URL(`../../assets/scripts/workshop-${id}-experiment.mjs`, import.meta.url), "utf8");
    assert.doesNotMatch(experiment, /localStorage|sessionStorage|fetch\s*\(|XMLHttpRequest|WebSocket|\.play\s*\(/);
  }
});
