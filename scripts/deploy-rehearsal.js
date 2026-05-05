const fs = require("node:fs");
const path = require("node:path");

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const ENV_FILE = process.env.ENV_FILE || path.join(process.cwd(), ".env");
const NODE_ENV = process.env.NODE_ENV || "development";
const DEFAULT_JWT_SECRET = "dev-only-change-this-secret";

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  const env = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx <= 0) continue;
    const key = trimmed.slice(0, idx).trim();
    const value = trimmed.slice(idx + 1).trim();
    env[key] = value;
  }
  return env;
}

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data: json };
}

function readValue(key, fileEnv) {
  const runtime = process.env[key];
  if (runtime !== undefined && runtime !== null && String(runtime).trim() !== "") {
    return String(runtime).trim();
  }
  return String(fileEnv[key] || "").trim();
}

function isTruthy(value) {
  const v = String(value || "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

function isPublicListenHost(value) {
  const host = String(value || "").trim().toLowerCase();
  return host === "0.0.0.0" || host === "::" || host === "[::]";
}

async function main() {
  const fileEnv = {
    ...parseEnvFile(path.join(process.cwd(), ".env.example")),
    ...parseEnvFile(ENV_FILE),
  };
  const required = ["JWT_SECRET", "CORS_ORIGINS", "TRUST_PROXY", "LISTEN_HOST"];
  const missing = required.filter((k) => !(process.env[k] || fileEnv[k]));

  if (missing.length > 0 && NODE_ENV === "production") {
    console.error(`[preflight] missing required env: ${missing.join(", ")}`);
    process.exit(1);
  }
  if (missing.length > 0) {
    console.warn(`[preflight] missing env in non-production mode: ${missing.join(", ")}`);
  }

  const jwtSecret = readValue("JWT_SECRET", fileEnv);
  if (NODE_ENV === "production") {
    if (!jwtSecret || jwtSecret === DEFAULT_JWT_SECRET || jwtSecret.length < 32) {
      console.error("[preflight] JWT_SECRET is weak for production (must be >= 32 chars, non-default)");
      process.exit(1);
    }
  }

  const listenHost = readValue("LISTEN_HOST", fileEnv);
  const trustProxy = readValue("TRUST_PROXY", fileEnv);
  const corsOrigins = readValue("CORS_ORIGINS", fileEnv);
  const metricsToken = readValue("METRICS_TOKEN", fileEnv);
  const metricsEnabled = readValue("METRICS_ENABLED", fileEnv);
  const metricsRequireToken = readValue("METRICS_REQUIRE_TOKEN", fileEnv);
  const allowPrivateAiBaseUrl = readValue("ALLOW_PRIVATE_AI_BASE_URL", fileEnv);

  if (NODE_ENV === "production" && String(trustProxy).toLowerCase() === "true") {
    console.error("[preflight] TRUST_PROXY=true is unsafe; use explicit hop count like TRUST_PROXY=1");
    process.exit(1);
  }

  if (NODE_ENV === "production" && corsOrigins.includes("*")) {
    console.error("[preflight] CORS_ORIGINS cannot include wildcard * in production");
    process.exit(1);
  }

  if (NODE_ENV === "production" && isPublicListenHost(listenHost)) {
    console.warn(
      "[preflight] LISTEN_HOST is public. Ensure external exposure is controlled by firewall/security-group/reverse-proxy."
    );
  }
  if (NODE_ENV === "production" && isTruthy(allowPrivateAiBaseUrl)) {
    console.warn(
      "[preflight] ALLOW_PRIVATE_AI_BASE_URL=true allows AI base URL to target localhost/private network addresses."
    );
  }

  const health = await getJson(`${BASE_URL}/api/health`);
  if (!health.ok || !health.data?.ok) {
    console.error(`[probe] /api/health failed, status=${health.status}`);
    process.exit(1);
  }

  const capabilities = await getJson(`${BASE_URL}/api/system/capabilities`);
  if (!capabilities.ok) {
    console.error(`[probe] /api/system/capabilities failed, status=${capabilities.status}`);
    process.exit(1);
  }

  if (metricsToken) {
    const metricsRes = await fetch(`${BASE_URL}/metrics`, {
      headers: { Authorization: `Bearer ${metricsToken}` },
    });
    if (!metricsRes.ok) {
      console.error(`[probe] /metrics failed with provided token, status=${metricsRes.status}`);
      process.exit(1);
    }
  } else if (isTruthy(metricsEnabled) && isTruthy(metricsRequireToken) && NODE_ENV === "production") {
    console.error("[preflight] METRICS_REQUIRE_TOKEN=true but METRICS_TOKEN is missing in production");
    process.exit(1);
  }

  console.log(`[ok] health=${health.data.ok}`);
  console.log(`[ok] pushEnabled=${Boolean(capabilities.data?.pushEnabled)}`);
  console.log(`[ok] passkeyEnabled=${Boolean(capabilities.data?.passkeyEnabled)}`);
  console.log(`[ok] jobsEnabled=${Boolean(capabilities.data?.jobsEnabled)}`);
  console.log(`[ok] plaidEnabled=${Boolean(capabilities.data?.plaidEnabled)}`);
  console.log(`[ok] listenHost=${listenHost || "(unset)"}`);
  console.log(`[ok] trustProxy=${trustProxy || "(unset)"}`);
  console.log("[ok] deployment rehearsal passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
