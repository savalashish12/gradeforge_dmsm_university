// GradeForge E2E smoke (demo path): boots backend + vite preview if needed,
// drives a real browser (system Edge/Chrome via playwright-core, no download)
// through the public pages and every role's sidebar. Screenshots land in
// frontend/screenshots/. Run: npm run smoke  (requires: npm run build first)
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(scriptDir, "..");
const root = path.resolve(frontendDir, "..");
const shotsDir = path.join(frontendDir, "screenshots");
mkdirSync(shotsDir, { recursive: true });

const API = process.env.SMOKE_API_URL ?? "http://127.0.0.1:8000";
const WEB = process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:5173";
const PASSWORDS = [process.env.SMOKE_PASSWORD ?? "Demo@12345", "Dmsm@2026"].filter(Boolean);
const ROLES = [
  { name: "admin", email: "admin@dmsm.edu", home: "/admin" },
  { name: "hod", email: "hod.cs@dmsm.edu", home: "/hod" },
  { name: "teacher", email: "teacher.ug@dmsm.edu", home: "/teacher" },
  { name: "student", email: "student.ug1@dmsm.edu", home: "/student" },
  { name: "tp_officer", email: "tp@dmsm.edu", home: "/tp-officer" },
];

const children = [];
function spawnLogged(label, cmd, args, cwd) {
  const child = spawn(cmd, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => process.env.SMOKE_VERBOSE && process.stdout.write(`[${label}] ${d}`));
  child.stderr.on("data", (d) => process.env.SMOKE_VERBOSE && process.stderr.write(`[${label}] ${d}`));
  children.push(child);
  return child;
}
async function waitFor(url, label, timeoutMs = 90000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for ${label} at ${url}`);
}
async function up(url) {
  try { return (await fetch(url)).status < 500; } catch { return false; }
}
function killAll() {
  for (const c of children) {
    try { c.kill(); } catch { /* already gone */ }
  }
}

function browserExe() {
  // Keep everything on the project drive: browser binaries live under
  // F:\GradeForge\.cache\playwright (PLAYWRIGHT_BROWSERS_PATH). No C: usage.
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? path.join(root, ".cache", "playwright");
  const wanted = process.platform === "win32" ? ["chrome.exe", "headless_shell.exe"] : ["chrome", "headless_shell"];
  const found = [];
  const walk = (dir, depth) => {
    if (depth > 6) return;
    let entries = [];
    try { entries = requireFs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (wanted.includes(e.name)) found.push(p);
    }
  };
  const requireFs = { readdirSync: (d, o) => readdirSync(d, o) };
  walk(cache, 0);
  const explicit = process.env.SMOKE_BROWSER;
  return (explicit && existsSync(explicit) ? explicit : null) ?? found[0] ?? null;
}

const report = { publicPages: {}, roles: {}, consoleErrors: [], deepLinks: {} };
let failures = 0;

async function shot(page, name) {
  await page.screenshot({ path: path.join(shotsDir, name), fullPage: false }).catch(() => {});
}

async function main() {
  // Servers (skip spawning when already serving, e.g. dev terminals open).
  if (!(await up(`${API}/health`))) {
    const py = process.platform === "win32"
      ? path.join(root, "venv", "Scripts", "python.exe")
      : (existsSync(path.join(root, "venv", "bin", "python")) ? path.join(root, "venv", "bin", "python") : "python3");
    spawnLogged("api", py, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"], path.join(root, "backend"));
    await waitFor(`${API}/health`, "backend");
  }
  if (!(await up(`${WEB}/`))) {
    if (!existsSync(path.join(frontendDir, "dist", "index.html"))) {
      execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build"], { cwd: frontendDir, stdio: "inherit" });
    }
    spawnLogged("web", process.execPath,
      [path.join(frontendDir, "node_modules", "vite", "bin", "vite.js"), "preview", "--host", "127.0.0.1", "--port", "5173"],
      frontendDir);
    await waitFor(`${WEB}/`, "frontend preview");
  }

  const exe = browserExe();
  if (!exe) {
    console.log(JSON.stringify({ skipped: "no browser under .cache/playwright; run: set PLAYWRIGHT_BROWSERS_PATH=F:\\GradeForge\\.cache\\playwright && npx playwright install chromium", report }, null, 2));
    return;
  }
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on("console", (m) => { if (m.type() === "error") report.consoleErrors.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => report.consoleErrors.push(String(e).slice(0, 300)));

  // --- public pages ---
  for (const [route, needle, shotName] of [
    ["/", "GradeForge", "home.png"],
    ["/academics", "Academics", "academics.png"],
    ["/features", "Features", null],
    ["/how-it-works", "How", null],
    ["/contact", "Contact", null],
    ["/verify/smoke-invalid-code", "Document not found", null],
  ]) {
    await page.goto(`${WEB}${route}`, { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const text = (await page.locator("body").innerText().catch(() => "")).toLowerCase();
    const ok = text.includes(needle.toLowerCase()) && text.length > 80;
    report.publicPages[route] = ok ? "ok" : "FAIL";
    if (!ok) failures++;
    if (shotName) await shot(page, shotName);
  }

  // --- logged-out guard ---
  await page.goto(`${WEB}/student/results`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  report.deepLinks.loggedOutGuard = page.url().includes("/login") ? "ok" : `FAIL (${page.url()})`;
  if (!report.deepLinks.loggedOutGuard.startsWith("ok")) failures++;

  // --- per-role login + sidebar click-through ---
  for (const role of ROLES) {
    const entry = { login: "FAIL", clicked: {}, token: null };
    report.roles[role.name] = entry;
    let loggedIn = false;
    for (const pw of [...new Set(PASSWORDS)]) {
      await page.goto(`${WEB}/login`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(800);
      await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(800);
      const emailBox = page.locator('input[type="email"]').first();
      const pwBox = page.locator('input[type="password"]').first();
      if (!(await emailBox.isVisible().catch(() => false))) continue;
      await emailBox.fill(role.email);
      await pwBox.fill(pw);
      await page.locator('button[type="submit"]').first().click();
      await page.waitForTimeout(2800);
      if (page.url().includes(role.home)) { loggedIn = true; break; }
    }
    if (!loggedIn) {
      failures++;
      entry.loginError = ((await page.locator("body").innerText().catch(() => "")) || "").slice(0, 220);
      continue;
    }
    entry.login = "ok";
    const token = await page.evaluate(() => {
      try { return JSON.parse(localStorage.getItem("gf-auth") ?? "{}")?.state?.token ?? null; } catch { return null; }
    });
    // First-login onboarding wizard (legacy demo users): click through to dashboard.
    for (let i = 0; i < 8; i++) {
      if (await page.locator("aside nav button").first().isVisible().catch(() => false)) break;
      let advanced = false;
      for (const label of ["Skip tour and finish", "Start setup", "Skip for now", "Continue", "Finish & open dashboard"]) {
        const btn = page.locator(`button:has-text("${label}")`).first();
        if (await btn.isVisible().catch(() => false)) { await btn.click().catch(() => {}); advanced = true; break; }
      }
      if (!advanced) break;
      await page.waitForTimeout(1100);
    }
    await shot(page, `dashboard-${role.name}.png`);

    // Deep-link preselection checks (data-dependent; skipped gracefully).
    if (role.name === "student" && token) {
      const subj = await page.evaluate(async (tok) => {
        const r = await fetch(`http://127.0.0.1:8000/marks/mine/subjects`, { headers: { Authorization: `Bearer ${tok}` } });
        const d = await r.json().catch(() => ({}));
        return d?.subjects?.[0] ?? null;
      }, token).catch(() => null);
      if (subj?.subject_id) {
        await page.goto(`${WEB}/student/subjects/${subj.subject_id}`, { waitUntil: "domcontentloaded" });
        const name = subj.subject_name ?? "";
        const found = await page.waitForFunction(
          (n) => document.body?.innerText?.includes(n),
          name, { timeout: 12000 },
        ).then(() => true).catch(() => false);
        report.deepLinks.studentSubjectDetail = found ? "ok" : "FAIL";
        if (!found) failures++;
      } else report.deepLinks.studentSubjectDetail = "skipped(no subject)";
    }
    if (role.name === "teacher" && token) {
      const ev = await page.evaluate(async (tok) => {
        const r = await fetch(`http://127.0.0.1:8000/evaluations/flagged?status=all`, { headers: { Authorization: `Bearer ${tok}` } });
        const d = await r.json().catch(() => []);
        return Array.isArray(d) && d[0] ? d[0] : null;
      }, token).catch(() => null);
      if (ev?.id) {
        await page.goto(`${WEB}/teacher/eval/${ev.id}`, { waitUntil: "domcontentloaded" });
        const found = await page.waitForFunction(
          () => /evaluation|review|criteria/i.test(document.body?.innerText ?? ""),
          undefined, { timeout: 12000 },
        ).then(() => true).catch(() => false);
        report.deepLinks.teacherEval = found ? "ok" : "FAIL";
        if (!found) failures++;
      } else report.deepLinks.teacherEval = "skipped(no flagged eval)";
      await page.goto(`${WEB}${role.home}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1500);
    }

    // Click every sidebar nav item; each must render non-trivial content.
    await page.waitForSelector("aside nav button", { timeout: 15000 }).catch(() => {});
    const buttons = page.locator("aside nav button");
    const count = await buttons.count();
    if (count === 0) { entry.clicked.__sidebar = "FAIL(no nav buttons)"; failures++; }
    for (let i = 0; i < count; i++) {
      const btn = buttons.nth(i);
      const label = ((await btn.innerText().catch(() => "")) || `item-${i}`).trim().split("\n")[0];
      if (!label) continue;
      await btn.click().catch(() => {});
      await page.waitForTimeout(900);
      const len = (await page.locator("body").innerText().catch(() => "")).trim().length;
      const ok = len > 60 && !page.url().includes("/login");
      entry.clicked[label] = ok ? "ok" : "FAIL";
      if (!ok) failures++;
    }
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  }

  await browser.close();
  console.log(JSON.stringify(report, null, 2));
  console.log(`\nSMOKE DONE failures=${failures} consoleErrors=${report.consoleErrors.length} screenshots=${shotsDir}`);
  if (failures > 0) process.exitCode = 1;
}

main()
  .catch((e) => { console.error("SMOKE ERROR", e); process.exitCode = 2; })
  .finally(() => { killAll(); setTimeout(() => process.exit(process.exitCode ?? 0), 400); });
