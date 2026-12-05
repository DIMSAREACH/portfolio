#!/usr/bin/env node
/**
 * Zero-cost local CI/CD verification runner for Portfolio (Backend + Frontend + Deploy Configs).
 *
 * Usage:
 *   node scripts/ci.mjs                    # Run full backend + frontend CI
 *   node scripts/ci.mjs --backend          # Run backend lint, test, build
 *   node scripts/ci.mjs --frontend         # Run frontend lint, test, build
 *   node scripts/ci.mjs --changed          # Run only stacks touched since origin/main
 *   node scripts/ci.mjs --skip-build       # Run lint + tests without build
 *   node scripts/ci.mjs --audit            # Include npm audit --omit=dev --audit-level=high
 *   node scripts/ci.mjs --deploy-check     # Validate render.yaml and frontend/vercel.json
 *   node scripts/ci.mjs --only-deploy-check# Only validate deployment configs
 */

import { spawnSync, execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const args = new Set(process.argv.slice(2));

const COLORS = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
};

const c = (color, text) => `${COLORS[color]}${text}${COLORS.reset}`;

function formatDuration(ms) {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${ms}ms`;
}

function getChangedFiles() {
  const candidates = ['@{u}..HEAD', 'origin/main..HEAD', 'HEAD~1..HEAD'];
  for (const range of candidates) {
    try {
      const committed = execSync(`git diff --name-only ${range}`, {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const unstaged = execSync('git status --porcelain', {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .split(/\r?\n/)
        .map((line) => line.slice(3).trim())
        .filter(Boolean);

      return Array.from(new Set([...committed, ...unstaged]));
    } catch {
      // Try next fallback range
    }
  }
  return null;
}

function validateDeployConfigs() {
  const errors = [];

  // 1. Validate frontend/vercel.json
  const vercelPath = resolve(ROOT, 'frontend', 'vercel.json');
  if (!existsSync(vercelPath)) {
    errors.push('Missing frontend/vercel.json');
  } else {
    try {
      const vercel = JSON.parse(readFileSync(vercelPath, 'utf8'));
      if (vercel.framework !== 'angular') {
        errors.push(`frontend/vercel.json: expected framework "angular", got "${vercel.framework}"`);
      }
      if (vercel.outputDirectory !== 'dist/frontend/browser') {
        errors.push(
          `frontend/vercel.json: expected outputDirectory "dist/frontend/browser", got "${vercel.outputDirectory}"`
        );
      }
      if (!Array.isArray(vercel.rewrites) || vercel.rewrites.length === 0) {
        errors.push('frontend/vercel.json: missing rewrites configuration');
      } else {
        const hasApiProxy = vercel.rewrites.some((r) => r.source === '/api/:path*');
        const hasSpaFallback = vercel.rewrites.some((r) => r.source === '/(.*)' && r.destination === '/');
        if (!hasApiProxy) errors.push('frontend/vercel.json: missing /api/:path* proxy rewrite');
        if (!hasSpaFallback) errors.push('frontend/vercel.json: missing SPA fallback rewrite');
      }
    } catch (err) {
      errors.push(`frontend/vercel.json: invalid JSON (${err.message})`);
    }
  }

  // 2. Validate render.yaml
  const renderPath = resolve(ROOT, 'render.yaml');
  if (!existsSync(renderPath)) {
    errors.push('Missing render.yaml');
  } else {
    const renderContent = readFileSync(renderPath, 'utf8');
    const requiredSnippets = [
      'rootDir: backend',
      'buildCommand: npm ci && npm run build',
      'startCommand: npm start',
      'healthCheckPath: /api/v1/health',
    ];
    for (const snippet of requiredSnippets) {
      if (!renderContent.includes(snippet)) {
        errors.push(`render.yaml: missing required configuration "${snippet}"`);
      }
    }
  }

  // 3. Validate Linux VPS Docker Compose + Caddyfile
  const vpsComposePath = resolve(ROOT, 'docker-compose.vps.yml');
  const caddyPath = resolve(ROOT, 'Caddyfile');
  if (!existsSync(vpsComposePath)) {
    errors.push('Missing docker-compose.vps.yml');
  } else {
    const vpsContent = readFileSync(vpsComposePath, 'utf8');
    for (const snippet of ['caddy:2-alpine', './Caddyfile:/etc/caddy/Caddyfile:ro', '/api/v1/health/ready']) {
      if (!vpsContent.includes(snippet)) {
        errors.push(`docker-compose.vps.yml: missing required configuration "${snippet}"`);
      }
    }
  }
  if (!existsSync(caddyPath)) {
    errors.push('Missing Caddyfile');
  }

  // 4. Ensure locked GitHub Actions auto-triggers are not accidentally reintroduced
  const lockedCiPath = resolve(ROOT, '.github', 'workflows', 'ci.yml');
  if (existsSync(lockedCiPath)) {
    const ciContent = readFileSync(lockedCiPath, 'utf8');
    if (/^\s*push:/m.test(ciContent)) {
      errors.push(
        '.github/workflows/ci.yml contains a push trigger (remove or disable while GitHub Actions is locked)'
      );
    }
  }

  if (errors.length > 0) {
    for (const err of errors) {
      console.error(c('red', `  ✖ ${err}`));
    }
    return false;
  }

  console.log(c('green', '  ✔ frontend/vercel.json valid (Angular + API proxy + SPA fallback)'));
  console.log(c('green', '  ✔ render.yaml valid (Node service + healthCheckPath /api/v1/health)'));
  console.log(c('green', '  ✔ docker-compose.vps.yml + Caddyfile valid (VPS Docker + Auto HTTPS)'));
  return true;
}

function runStep(label, command, cwd) {
  console.log(`\n${c('cyan', '▶')} ${c('bold', label)} ${c('dim', `(${command})`)}`);
  const start = Date.now();
  const result = spawnSync(command, {
    cwd,
    stdio: 'inherit',
    shell: true,
  });
  const duration = Date.now() - start;
  const ok = result.status === 0;
  console.log(
    ok
      ? c('green', `✔ ${label} passed in ${formatDuration(duration)}`)
      : c('red', `✖ ${label} failed in ${formatDuration(duration)} (exit code ${result.status ?? 1})`)
  );
  return { label, ok, duration };
}

function main() {
  const onlyDeployCheck = args.has('--only-deploy-check');
  const doDeployCheck = args.has('--deploy-check') || onlyDeployCheck;
  const skipBuild = args.has('--skip-build');
  const includeAudit = args.has('--audit');
  const changedOnly = args.has('--changed') && process.env.CI_FULL !== '1';

  let runBackend = args.has('--backend');
  let runFrontend = args.has('--frontend');

  if (!onlyDeployCheck && !runBackend && !runFrontend) {
    if (changedOnly) {
      const changedFiles = getChangedFiles();
      if (changedFiles === null) {
        runBackend = true;
        runFrontend = true;
      } else {
        runBackend = changedFiles.some((f) => f.startsWith('backend/'));
        runFrontend = changedFiles.some((f) => f.startsWith('frontend/'));
        console.log(c('dim', `Changed files detected (${changedFiles.length}):`));
        if (!runBackend && !runFrontend) {
          console.log(
            c('yellow', 'No backend/ or frontend/ changes detected — skipping heavy test suites.')
          );
          console.log(c('dim', 'Tip: run "npm run ci" anytime for a full verification.'));
        }
      }
    } else {
      runBackend = true;
      runFrontend = true;
    }
  }

  const results = [];
  const totalStart = Date.now();

  console.log(c('bold', '\n=== Portfolio Local CI/CD Pipeline ==='));

  if (doDeployCheck) {
    console.log(`\n${c('cyan', '▶')} ${c('bold', 'Deploy Config Verification')}`);
    const start = Date.now();
    const ok = validateDeployConfigs();
    results.push({ label: 'Deploy Configs (Vercel + Render)', ok, duration: Date.now() - start });
    if (!ok) {
      printSummary(results, Date.now() - totalStart);
      process.exit(1);
    }
  }

  const backendDir = resolve(ROOT, 'backend');
  const frontendDir = resolve(ROOT, 'frontend');

  if (runBackend) {
    if (includeAudit) {
      const res = runStep('Backend Security Audit', 'npm audit --omit=dev --audit-level=high', backendDir);
      results.push(res);
      if (!res.ok) return finish(results, totalStart, 1);
    }
    for (const [label, cmd] of [
      ['Backend Lint', 'npm run lint'],
      ['Backend Tests', 'npm test'],
      ...(!skipBuild ? [['Backend Build', 'npm run build']] : []),
    ]) {
      const res = runStep(label, cmd, backendDir);
      results.push(res);
      if (!res.ok) return finish(results, totalStart, 1);
    }
  }

  if (runFrontend) {
    if (includeAudit) {
      const res = runStep('Frontend Security Audit', 'npm audit --omit=dev --audit-level=high', frontendDir);
      results.push(res);
      if (!res.ok) return finish(results, totalStart, 1);
    }
    for (const [label, cmd] of [
      ['Frontend Lint', 'npm run lint'],
      ['Frontend Tests', 'npx ng test --watch=false'],
      ...(!skipBuild ? [['Frontend Build', 'npm run build']] : []),
    ]) {
      const res = runStep(label, cmd, frontendDir);
      results.push(res);
      if (!res.ok) return finish(results, totalStart, 1);
    }
  }

  finish(results, totalStart, 0);
}

function printSummary(results, totalMs) {
  console.log(c('bold', '\n=== CI/CD Summary ==='));
  for (const r of results) {
    const icon = r.ok ? c('green', 'PASS') : c('red', 'FAIL');
    console.log(`  [${icon}] ${r.label} (${formatDuration(r.duration)})`);
  }
  console.log(c('dim', `Total time: ${formatDuration(totalMs)}\n`));
}

function finish(results, totalStart, code) {
  printSummary(results, Date.now() - totalStart);
  process.exit(code);
}

main();
