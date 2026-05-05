const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { randomBytes, createHash, createCipheriv, createDecipheriv } = require("node:crypto");
const express = require("express");
const compression = require("compression");
const cors = require("cors");
const multer = require("multer");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const dayjs = require("dayjs");
const webpush = require("web-push");
const cron = require("node-cron");
const promClient = require("prom-client");
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require("@simplewebauthn/server");
const { Configuration, PlaidApi, PlaidEnvironments } = require("plaid");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { z } = require("zod");
const { getDb, closeDb, nowIso } = require("./db");
const { monthKey, monthRange, calculateDailyAllowance, clampCurrency } = require("./services/finance");
const { generateAdvice } = require("./services/advisor");
const { parseExpenseText } = require("./services/expenseParser");
const { recognizeImageText } = require("./services/ocr");
const { evaluateChallenge } = require("./services/challenge");

const PORT = Number(process.env.PORT || 3000);
const LISTEN_HOST = String(process.env.LISTEN_HOST || "0.0.0.0");
const NODE_ENV = String(process.env.NODE_ENV || "development");
const DEFAULT_JWT_SECRET = "dev-only-change-this-secret";
const JWT_SECRET = process.env.JWT_SECRET || DEFAULT_JWT_SECRET;
const TOKEN_EXPIRES_IN = process.env.TOKEN_EXPIRES_IN || "7d";
const DEFAULT_ALLOWED_ORIGINS = ["http://localhost:3000", "http://127.0.0.1:3000"];
const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);
const CORS_ORIGINS = allowedOrigins.length > 0 ? allowedOrigins : DEFAULT_ALLOWED_ORIGINS;
const TRUST_PROXY = process.env.TRUST_PROXY || "";
const APP_ORIGIN = process.env.APP_ORIGIN || CORS_ORIGINS[0] || "http://localhost:3000";
const METRICS_TOKEN = String(process.env.METRICS_TOKEN || "");
const METRICS_ENABLED = String(process.env.METRICS_ENABLED || "true") !== "false";
const METRICS_REQUIRE_TOKEN = String(process.env.METRICS_REQUIRE_TOKEN || (NODE_ENV === "production" ? "true" : "false")) === "true";
const VAPID_PUBLIC_KEY = String(process.env.VAPID_PUBLIC_KEY || "");
const VAPID_PRIVATE_KEY = String(process.env.VAPID_PRIVATE_KEY || "");
const VAPID_SUBJECT = String(process.env.VAPID_SUBJECT || "mailto:ops@example.com");
const PUSH_ENABLED = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
const PASSKEY_ENABLED = String(process.env.PASSKEY_ENABLED || "true") !== "false";
const PASSKEY_RP_NAME = String(process.env.PASSKEY_RP_NAME || "EndSure");
const PASSKEY_ORIGIN = String(process.env.PASSKEY_ORIGIN || APP_ORIGIN);
const PASSKEY_RP_ID = String(
  process.env.PASSKEY_RP_ID ||
    (() => {
      try {
        return new URL(PASSKEY_ORIGIN).hostname;
      } catch (_error) {
        return "localhost";
      }
    })()
);
const PASSKEY_EXPECTED_ORIGINS = [...new Set([PASSKEY_ORIGIN, APP_ORIGIN, ...CORS_ORIGINS])];
const JOBS_ENABLED = String(process.env.JOBS_ENABLED || "true") !== "false";
const COMMUNITY_FEATURE_ENABLED = String(process.env.COMMUNITY_FEATURE_ENABLED || "true") !== "false";

const PLAID_ENABLED = Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);
const PLAID_ENV = String(process.env.PLAID_ENV || "sandbox");
const PLAID_WEBHOOK_URL = String(process.env.PLAID_WEBHOOK_URL || "");
const PLAID_REFRESH_ENABLED = String(process.env.PLAID_REFRESH_ENABLED || "false") === "true";
const PLAID_PRODUCTS = String(process.env.PLAID_PRODUCTS || "transactions")
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);
const PLAID_COUNTRY_CODES = String(process.env.PLAID_COUNTRY_CODES || "US")
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);
const AI_PROVIDER = String(process.env.AI_PROVIDER || "openai_compatible");
const AI_BASE_URL = String(process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/g, "");
const AI_MODEL = String(process.env.AI_MODEL || "gpt-4.1-mini");
const AI_API_KEY = String(process.env.AI_API_KEY || "");
const AI_TIMEOUT_MS = Math.min(30000, Math.max(3000, Number(process.env.AI_TIMEOUT_MS || 12000)));
const ALLOW_PRIVATE_AI_BASE_URL =
  String(process.env.ALLOW_PRIVATE_AI_BASE_URL || (NODE_ENV === "production" ? "false" : "true")) === "true";
const REGISTER_BOT_DEFENSE_ENABLED = String(process.env.REGISTER_BOT_DEFENSE_ENABLED || "true") !== "false";
const REGISTER_CHALLENGE_TTL_SECONDS = Math.min(
  1800,
  Math.max(60, Number(process.env.REGISTER_CHALLENGE_TTL_SECONDS || 600))
);
const REGISTER_FORM_MIN_FILL_MS = Math.min(
  10000,
  Math.max(400, Number(process.env.REGISTER_FORM_MIN_FILL_MS || 1200))
);
const REGISTER_MAX_ATTEMPTS_PER_IP_10M = Math.min(
  200,
  Math.max(5, Number(process.env.REGISTER_MAX_ATTEMPTS_PER_IP_10M || 20))
);
const REGISTER_MAX_SUCCESS_PER_IP_1H = Math.min(
  100,
  Math.max(2, Number(process.env.REGISTER_MAX_SUCCESS_PER_IP_1H || 6))
);
const REGISTER_LIMIT_WINDOW_MS = Math.min(
  60 * 60 * 1000,
  Math.max(60 * 1000, Number(process.env.REGISTER_LIMIT_WINDOW_MS || 15 * 60 * 1000))
);
const REGISTER_LIMIT_PER_WINDOW = Math.min(
  200,
  Math.max(2, Number(process.env.REGISTER_LIMIT_PER_WINDOW || 12))
);
const HTTP_REQUEST_TIMEOUT_MS = Math.min(
  10 * 60 * 1000,
  Math.max(10 * 1000, Number(process.env.HTTP_REQUEST_TIMEOUT_MS || 120000))
);
const HTTP_HEADERS_TIMEOUT_MS = Math.min(
  5 * 60 * 1000,
  Math.max(10 * 1000, Number(process.env.HTTP_HEADERS_TIMEOUT_MS || 60000))
);
const HTTP_KEEP_ALIVE_TIMEOUT_MS = Math.min(
  120000,
  Math.max(1000, Number(process.env.HTTP_KEEP_ALIVE_TIMEOUT_MS || 5000))
);

const app = express();
app.disable("x-powered-by");

function assertRuntimeConfig() {
  if (NODE_ENV !== "production") return;
  if (JWT_SECRET === DEFAULT_JWT_SECRET || String(JWT_SECRET).length < 32) {
    throw new Error("Invalid JWT_SECRET in production. Please set a strong secret with at least 32 characters.");
  }
  if (String(TRUST_PROXY || "").trim().toLowerCase() === "true") {
    console.warn(
      "[security] TRUST_PROXY=true trusts all upstream proxies and can allow IP spoofing. " +
        "Use an explicit hop count (for example TRUST_PROXY=1)."
    );
  }
  const listen = String(LISTEN_HOST || "").trim();
  if (listen === "0.0.0.0" || listen === "::" || listen === "[::]") {
    console.warn(
      "[security] LISTEN_HOST is public (" +
        `${listen}). Ensure host firewall / reverse proxy policy is correct and avoid direct internet exposure.`
    );
    if (String(TRUST_PROXY || "").trim()) {
      console.warn(
        "[security] LISTEN_HOST is public while TRUST_PROXY is enabled. " +
          "Only do this when traffic is guaranteed to come through your trusted reverse proxy chain."
      );
    }
  }
}

assertRuntimeConfig();

if (PUSH_ENABLED) {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
}

const metricsRegister = new promClient.Registry();
promClient.collectDefaultMetrics({ register: metricsRegister, prefix: "endsure_" });
const httpRequestsTotal = new promClient.Counter({
  name: "endsure_http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "route", "status"],
  registers: [metricsRegister],
});
const httpRequestDuration = new promClient.Histogram({
  name: "endsure_http_request_duration_seconds",
  help: "HTTP request duration in seconds",
  labelNames: ["method", "route", "status"],
  buckets: [0.005, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [metricsRegister],
});

if (TRUST_PROXY) {
  if (String(TRUST_PROXY).toLowerCase() === "true") {
    // Safer fallback: treat boolean true as one trusted reverse proxy hop.
    app.set("trust proxy", 1);
  } else if (!Number.isNaN(Number(TRUST_PROXY))) {
    app.set("trust proxy", Number(TRUST_PROXY));
  } else {
    app.set("trust proxy", TRUST_PROXY);
  }
}

const uploadDir = path.join(__dirname, "..", "data", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || ".png");
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image uploads are supported"));
    }
    cb(null, true);
  },
});

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientRateLimitKey(req),
  skip(req) {
    return req.path === "/api/health" || req.path === "/api/system/capabilities" || req.path === "/metrics";
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientRateLimitKey(req),
});

const registerLimiter = rateLimit({
  windowMs: REGISTER_LIMIT_WINDOW_MS,
  limit: REGISTER_LIMIT_PER_WINDOW,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientRateLimitKey(req),
  message: { error: "Too many registration attempts, please retry later" },
});

const registerChallengeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 80,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientRateLimitKey(req),
  message: { error: "Too many challenge requests, please retry later" },
});

const ocrLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientRateLimitKey(req),
});

const communityWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientRateLimitKey(req),
  message: { error: "Too many community actions, please retry later" },
});

const adminWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => actorRateLimitKey(req, "admin"),
  skip(req) {
    const method = String(req.method || "").toUpperCase();
    return method === "GET" || method === "HEAD" || method === "OPTIONS";
  },
  message: { error: "Too many admin write operations, please retry later" },
});

app.use(globalLimiter);
app.use(compression());
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
      },
    },
  })
);
app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (CORS_ORIGINS.includes(origin)) return cb(null, true);
      return cb(new Error("CORS origin not allowed"));
    },
    methods: ["GET", "POST", "PATCH", "DELETE"],
    credentials: false,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(
  express.static(path.join(__dirname, "..", "public"), {
    etag: true,
    maxAge: "7d",
    setHeaders(res, filePath) {
      if (filePath.endsWith(".html")) {
        res.setHeader("Cache-Control", "public, max-age=0");
        return;
      }
      if (/\.(?:js|css|png|svg|webp|ico|webmanifest)$/i.test(filePath)) {
        res.setHeader("Cache-Control", "public, max-age=604800");
      }
    },
  })
);
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use((req, res, next) => {
  const started = httpRequestDuration.startTimer();
  res.on("finish", () => {
    const route = req.route?.path
      ? `${req.baseUrl || ""}${req.route.path}`
      : String(req.path || req.originalUrl || "unknown").replace(/\/\d+/g, "/:id");
    const labels = {
      method: req.method,
      route,
      status: String(res.statusCode),
    };
    httpRequestsTotal.inc(labels);
    started(labels);
  });
  next();
});

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function signToken(user) {
  return jwt.sign(
    {
      uid: user.id,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn: TOKEN_EXPIRES_IN }
  );
}

function isAdminEmail(email) {
  return ADMIN_EMAILS.includes(String(email || "").toLowerCase());
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const [, token] = authHeader.split(" ");
  if (!token) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: Number(payload.uid),
      email: String(payload.email || ""),
    };
    return next();
  } catch (_error) {
    return res.status(401).json({ error: "Invalid token" });
  }
}

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((x) => x.trim().toLowerCase())
  .filter(Boolean);
const ADMIN_RULE_AI_CONFIG_KEY = "ai_assistant_provider_config_v1";

const plaidBasePath = PlaidEnvironments[PLAID_ENV] || PlaidEnvironments.sandbox;
const PLAID_WEBHOOK_AUTH_TOKEN = String(process.env.PLAID_WEBHOOK_AUTH_TOKEN || "");
const plaidClient =
  PLAID_ENABLED
    ? new PlaidApi(
        new Configuration({
          basePath: plaidBasePath,
          baseOptions: {
            headers: {
              "PLAID-CLIENT-ID": process.env.PLAID_CLIENT_ID,
              "PLAID-SECRET": process.env.PLAID_SECRET,
            },
          },
        })
      )
    : null;

function normalizeClientIp(value) {
  let ip = String(value || "").trim();
  if (!ip) return "";
  if (ip.includes(",")) ip = ip.split(",")[0].trim();
  const bracketedIpv6Match = ip.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (bracketedIpv6Match) ip = bracketedIpv6Match[1];
  const ipv4WithPortMatch = ip.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (ipv4WithPortMatch) ip = ipv4WithPortMatch[1];
  if (ip.startsWith("::ffff:")) ip = ip.slice(7);
  return ip;
}

function clientIp(req) {
  return normalizeClientIp(req.ip) || normalizeClientIp(req.socket?.remoteAddress) || "";
}

function clientRateLimitKey(req) {
  return ipKeyGenerator(clientIp(req) || "unknown");
}

function actorRateLimitKey(req, prefix = "ip") {
  const userId = Number(req.user?.id || 0);
  if (userId > 0) return `${prefix}:user:${userId}`;
  return `${prefix}:ip:${clientRateLimitKey(req)}`;
}

async function logAuthEvent(db, req, event) {
  await db.run(
    `INSERT INTO auth_events
      (user_id, email, event_type, result, ip, user_agent, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    event.userId || null,
    String(event.email || "").toLowerCase() || null,
    event.type,
    event.result,
    clientIp(req).slice(0, 90),
    String(req.headers["user-agent"] || "").slice(0, 300),
    event.details ? String(event.details).slice(0, 600) : null,
    nowIso()
  );
}

async function getRecentAuthFailCount(db, email, minutes = 15) {
  const since = dayjs().subtract(minutes, "minute").toISOString();
  const row = await db.get(
    `SELECT COUNT(*) AS count
     FROM auth_events
     WHERE email = ?
       AND result = 'failed'
       AND created_at >= ?`,
    String(email || "").toLowerCase(),
    since
  );
  return Number(row?.count || 0);
}

async function getRecentRegisterIpCount(db, ip, minutes = 10, result = "all") {
  const since = dayjs().subtract(minutes, "minute").toISOString();
  const safeIp = String(ip || "").slice(0, 90);
  const row = await db.get(
    `SELECT COUNT(*) AS count
     FROM auth_events
     WHERE event_type = 'register'
       AND ip = ?
       AND (? = 'all' OR result = ?)
       AND created_at >= ?`,
    safeIp,
    result,
    result,
    since
  );
  return Number(row?.count || 0);
}

const usedRegisterChallengeNonces = new Map();

function pruneUsedRegisterChallengeNonces() {
  const now = Date.now();
  for (const [nonce, expAt] of usedRegisterChallengeNonces.entries()) {
    if (Number(expAt || 0) <= now) usedRegisterChallengeNonces.delete(nonce);
  }
}

function createRegisterChallenge() {
  const left = Math.floor(Math.random() * 8) + 2;
  const right = Math.floor(Math.random() * 9) + 1;
  const nonce = randomBytes(12).toString("base64url");
  const challengeToken = jwt.sign(
    {
      type: "register_challenge",
      left,
      right,
      nonce,
    },
    JWT_SECRET,
    { expiresIn: `${REGISTER_CHALLENGE_TTL_SECONDS}s` }
  );
  return {
    challengeToken,
    prompt: `${left} + ${right} = ?`,
    ttlSeconds: REGISTER_CHALLENGE_TTL_SECONDS,
  };
}

function validateRegisterChallenge(challengeToken, challengeAnswer) {
  pruneUsedRegisterChallengeNonces();
  const token = String(challengeToken || "");
  if (!token) return { ok: false, reason: "missing_challenge_token" };
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch (_error) {
    return { ok: false, reason: "invalid_or_expired_challenge" };
  }
  if (!payload || payload.type !== "register_challenge") {
    return { ok: false, reason: "invalid_challenge_type" };
  }
  const nonce = String(payload.nonce || "");
  if (!nonce) return { ok: false, reason: "invalid_challenge_nonce" };
  if (usedRegisterChallengeNonces.has(nonce)) {
    return { ok: false, reason: "challenge_reused" };
  }
  const expected = Number(payload.left || 0) + Number(payload.right || 0);
  const answer = Number(String(challengeAnswer || "").trim());
  if (!Number.isFinite(answer) || answer !== expected) {
    return { ok: false, reason: "incorrect_challenge_answer" };
  }
  const expMs = Number(payload.exp || 0) * 1000 || Date.now() + REGISTER_CHALLENGE_TTL_SECONDS * 1000;
  usedRegisterChallengeNonces.set(nonce, expMs);
  return { ok: true };
}

async function resolveUserRole(db, userId, email) {
  const row = await db.get(`SELECT is_admin, is_suspended FROM users WHERE id = ?`, userId);
  const isAdminByEmail = isAdminEmail(email);
  return {
    isAdmin: Number(row?.is_admin || 0) === 1 || isAdminByEmail,
    isSuspended: Number(row?.is_suspended || 0) === 1,
  };
}

async function requireAdmin(req, res, next) {
  const db = await getDb();
  const role = await resolveUserRole(db, req.user.id, req.user.email);
  if (role.isSuspended) return res.status(403).json({ error: "Account is suspended" });
  if (!role.isAdmin) return res.status(403).json({ error: "Admin only" });
  return next();
}

async function verifyAdminPasswordConfirmation(db, req, res, reason = "admin_sensitive_operation") {
  const confirmPassword = String(req.body?.confirmPassword || "");
  if (!confirmPassword) {
    return res.status(400).json({ error: "confirmPassword is required for sensitive admin action" });
  }
  if (confirmPassword.length < 8 || confirmPassword.length > 72) {
    return res.status(400).json({ error: "confirmPassword length is invalid" });
  }
  const user = await db.get(`SELECT id, email, password_hash FROM users WHERE id = ?`, req.user.id);
  if (!user) return res.status(404).json({ error: "Admin user not found" });
  if (!user.password_hash) {
    return res.status(400).json({ error: "Password confirmation is unavailable for this account" });
  }
  const ok = await bcrypt.compare(confirmPassword, user.password_hash);
  if (!ok) {
    await logAuthEvent(db, req, {
      userId: user.id,
      email: user.email,
      type: "admin_reauth",
      result: "failed",
      details: reason,
    });
    return res.status(403).json({ error: "Invalid confirmPassword" });
  }
  return true;
}

function readPaginationQuery(req, defaultLimit = 50, maxLimit = 200) {
  const parsedLimit = Number(req.query.limit);
  const parsedOffset = Number(req.query.offset);
  const safeLimit = Number.isFinite(parsedLimit) ? Math.trunc(parsedLimit) : Number(defaultLimit);
  const safeOffset = Number.isFinite(parsedOffset) ? Math.trunc(parsedOffset) : 0;
  const limit = Math.min(maxLimit, Math.max(1, safeLimit || Number(defaultLimit)));
  const offset = Math.max(0, safeOffset || 0);
  const paged = String(req.query.paged || "false") === "true";
  return { limit, offset, paged };
}

function readDateRangeQuery(req, options = {}) {
  const maxRangeDays = Number(options.maxRangeDays || 366);
  const fromRaw = String(req.query.from || "").trim();
  const toRaw = String(req.query.to || "").trim();

  const parseBoundary = (value, isEnd) => {
    if (!value) return "";
    const parsed = dayjs(value);
    if (!parsed.isValid()) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return (isEnd ? parsed.endOf("day") : parsed.startOf("day")).toISOString();
    }
    return parsed.toISOString();
  };

  const fromIso = parseBoundary(fromRaw, false);
  const toIso = parseBoundary(toRaw, true);
  if (fromIso === null) return { error: "Invalid from date format" };
  if (toIso === null) return { error: "Invalid to date format" };
  if (fromIso && toIso && dayjs(fromIso).isAfter(dayjs(toIso))) {
    return { error: "from must be earlier than to" };
  }
  if (fromIso && toIso) {
    const diffDays = dayjs(toIso).diff(dayjs(fromIso), "day", true);
    if (diffDays > maxRangeDays) {
      return { error: `Date range is too large (max ${maxRangeDays} days)` };
    }
  }
  return { fromIso, toIso };
}

function csvEscapeCell(value) {
  let text = String(value ?? "");
  // Prevent CSV formula injection when opened in spreadsheet software.
  if (/^[=\-+@]/.test(text)) {
    text = `'${text}`;
  }
  if (!/[",\r\n]/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
}

function sendCsv(res, filename, rows, columns) {
  const safeFilename = String(filename || "export.csv").replace(/[^\w.\-]/g, "_");
  const header = columns.map((x) => csvEscapeCell(x.label)).join(",");
  const bodyLines = (rows || []).map((row) =>
    columns.map((x) => csvEscapeCell(row?.[x.key])).join(",")
  );
  const content = ["\uFEFF" + header, ...bodyLines].join("\r\n");
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="${safeFilename}"`);
  res.send(content);
}

function normalizeAiBaseUrl(url) {
  const value = String(url || "").trim();
  if (!value) return AI_BASE_URL;
  return value.replace(/\/+$/g, "");
}

function isPrivateOrLocalHostName(hostname) {
  const host = String(hostname || "").trim().toLowerCase();
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "::1" || host === "::" || host === "0:0:0:0:0:0:0:1") return true;
  if (host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:")) return true;

  const v4 = host.match(/^(\d{1,3})(?:\.(\d{1,3})){3}$/);
  if (v4) {
    const parts = host.split(".").map((x) => Number(x));
    if (parts.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function validateAiBaseUrlForSecurity(baseUrl) {
  const target = normalizeAiBaseUrl(baseUrl || AI_BASE_URL);
  let parsed;
  try {
    parsed = new URL(target);
  } catch (_error) {
    return { ok: false, error: "Invalid AI base URL" };
  }
  if (NODE_ENV === "production" && parsed.protocol !== "https:") {
    return { ok: false, error: "AI base URL must use HTTPS in production" };
  }
  if (!ALLOW_PRIVATE_AI_BASE_URL && isPrivateOrLocalHostName(parsed.hostname)) {
    return {
      ok: false,
      error: "AI base URL cannot target localhost/private network addresses",
    };
  }
  return { ok: true, normalized: target };
}

function buildSecretKey() {
  return createHash("sha256").update(`endsure-admin-rule:${JWT_SECRET}`).digest();
}

function encryptSecret(plainText) {
  const plain = String(plainText || "");
  if (!plain) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", buildSecretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

function decryptSecret(payload) {
  const value = String(payload || "");
  if (!value) return "";
  if (!value.startsWith("enc:v1:")) return value;
  const parts = value.split(":");
  if (parts.length !== 5) return "";
  const [_, version, ivB64, tagB64, contentB64] = parts;
  if (version !== "v1") return "";
  try {
    const decipher = createDecipheriv("aes-256-gcm", buildSecretKey(), Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(contentB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch (_error) {
    return "";
  }
}

function maskApiKey(apiKey) {
  const value = String(apiKey || "");
  if (!value) return "";
  if (value.length <= 8) return `${value.slice(0, 1)}***${value.slice(-1)}`;
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

async function getAdminRule(db, ruleKey) {
  return db.get(`SELECT * FROM admin_rules WHERE rule_key = ?`, ruleKey);
}

async function upsertAdminRule(db, ruleKey, ruleJson, userId) {
  const now = nowIso();
  await db.run(
    `INSERT INTO admin_rules (rule_key, rule_json, updated_by_user_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(rule_key) DO UPDATE SET
       rule_json = excluded.rule_json,
       updated_by_user_id = excluded.updated_by_user_id,
       updated_at = excluded.updated_at`,
    ruleKey,
    JSON.stringify(ruleJson),
    userId || null,
    now,
    now
  );
}

async function getResolvedAiConfig(db) {
  const base = {
    provider: AI_PROVIDER,
    baseUrl: normalizeAiBaseUrl(AI_BASE_URL),
    model: AI_MODEL,
    apiKey: String(AI_API_KEY || ""),
    source: AI_API_KEY ? "env" : "default",
  };
  const row = await getAdminRule(db, ADMIN_RULE_AI_CONFIG_KEY);
  if (!row?.rule_json) return base;
  try {
    const parsed = JSON.parse(row.rule_json);
    if (parsed && typeof parsed === "object") {
      const savedApiKey = decryptSecret(parsed.apiKeyEncrypted || "");
      return {
        provider: String(parsed.provider || base.provider),
        baseUrl: normalizeAiBaseUrl(parsed.baseUrl || base.baseUrl),
        model: String(parsed.model || base.model),
        apiKey: savedApiKey || base.apiKey,
        source: "admin_rule",
      };
    }
  } catch (_error) {
    return base;
  }
  return base;
}

async function buildAdminAiConfigView(db) {
  const config = await getResolvedAiConfig(db);
  const rule = await getAdminRule(db, ADMIN_RULE_AI_CONFIG_KEY);
  let updatedBy = null;
  let updatedByUserId = null;
  let updatedAt = null;
  if (rule) {
    updatedByUserId = rule.updated_by_user_id ? Number(rule.updated_by_user_id) : null;
    updatedAt = rule.updated_at || null;
    if (updatedByUserId) {
      const user = await db.get(
        `SELECT email, nickname
         FROM users
         WHERE id = ?`,
        updatedByUserId
      );
      if (user) updatedBy = user.nickname || user.email || null;
    }
  }
  return {
    provider: config.provider,
    baseUrl: config.baseUrl,
    model: config.model,
    hasApiKey: Boolean(config.apiKey),
    apiKeyMask: config.apiKey ? maskApiKey(config.apiKey) : "",
    source: config.source,
    updatedAt,
    updatedByUserId,
    updatedBy,
  };
}

function extractTextFromCompletion(content) {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((item) => {
        if (typeof item === "string") return item;
        if (item && typeof item === "object" && typeof item.text === "string") return item.text;
        return "";
      })
      .join("\n")
      .trim();
  }
  return "";
}

function parseAdviceFromLlmText(text) {
  const raw = String(text || "").trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const decision = String(parsed.decision || "").trim();
      const analysis = Array.isArray(parsed.analysis)
        ? parsed.analysis.map((x) => String(x)).filter(Boolean).slice(0, 6)
        : [];
      if (decision || analysis.length > 0) {
        return {
          decision: decision || "建议",
          analysis: analysis.length > 0 ? analysis : [raw.slice(0, 240)],
        };
      }
    }
  } catch (_error) {
    // Fall through
  }
  return {
    decision: "AI 建议",
    analysis: raw.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, 6),
  };
}

async function generateAdviceWithLlm(config, scenario, context) {
  if (!config?.apiKey) return null;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const endpoint = `${normalizeAiBaseUrl(config.baseUrl)}/chat/completions`;
    const payload = {
      model: config.model,
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content:
            "You are a practical budgeting assistant. Return JSON only: {\"decision\": string, \"analysis\": string[]}. Keep analysis <= 6 bullets and concise.",
        },
        {
          role: "user",
          content: JSON.stringify({ scenario, context }),
        },
      ],
    };
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      const message = await response.text().catch(() => "");
      throw new Error(`LLM request failed (${response.status}): ${message.slice(0, 180)}`);
    }
    const data = await response.json();
    const text = extractTextFromCompletion(data?.choices?.[0]?.message?.content);
    return parseAdviceFromLlmText(text);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function ensureCategoryIdByName(db, name) {
  const row = await db.get(`SELECT id FROM categories WHERE name = ?`, name);
  return row?.id || null;
}

async function getMonthlyBudget(db, userId, month) {
  const row = await db.get(`SELECT * FROM budgets WHERE user_id = ? AND month = ?`, userId, month);
  if (row) return row;
  const user = await db.get(`SELECT monthly_budget FROM users WHERE id = ?`, userId);
  return {
    month,
    total_budget: Number(user?.monthly_budget || 0),
    food_budget: null,
    shopping_budget: null,
    entertainment_budget: null,
    transport_budget: null,
  };
}

async function getMonthSpent(db, userId, month) {
  const { startDate, endDate } = monthRange(month);
  const row = await db.get(
    `SELECT COALESCE(SUM(amount), 0) AS spent
     FROM expenses
     WHERE user_id = ? AND expense_date BETWEEN ? AND ?`,
    userId,
    startDate,
    endDate
  );
  return Number(row?.spent || 0);
}

async function getCategoryTotals(db, userId, month) {
  const { startDate, endDate } = monthRange(month);
  return db.all(
    `SELECT c.id, c.name, COALESCE(SUM(e.amount), 0) AS total
     FROM categories c
     LEFT JOIN expenses e
       ON e.category_id = c.id
      AND e.user_id = ?
      AND e.expense_date BETWEEN ? AND ?
     GROUP BY c.id, c.name
     ORDER BY total DESC`,
    userId,
    startDate,
    endDate
  );
}

async function getBudgetSnapshot(db, userId, month = monthKey()) {
  const budget = await getMonthlyBudget(db, userId, month);
  const monthSpent = await getMonthSpent(db, userId, month);
  const daily = calculateDailyAllowance({
    totalBudget: Number(budget.total_budget || 0),
    monthSpent,
    today: dayjs(),
  });
  return {
    month,
    totalBudget: clampCurrency(budget.total_budget || 0),
    monthSpent: daily.monthSpent,
    monthRemaining: daily.remaining,
    daysLeft: daily.daysLeft,
    avgDailyAllowance: daily.baseDaily,
    todayRecommendedLimit: daily.todayLimit,
    weekendBuffer: daily.weekendBuffer,
    categoryBudgets: {
      food: budget.food_budget,
      shopping: budget.shopping_budget,
      entertainment: budget.entertainment_budget,
      transport: budget.transport_budget,
    },
  };
}

async function getSubscriptionReminders(db, userId, daysAhead = 3) {
  const subs = await db.all(
    `SELECT *
     FROM subscriptions
     WHERE user_id = ? AND is_active = 1
     ORDER BY billing_day ASC`,
    userId
  );
  const today = dayjs();
  const reminders = [];

  for (const sub of subs) {
    if ((sub.cycle || "monthly") !== "monthly") continue;
    let billDate = dayjs().date(Math.min(sub.billing_day, dayjs().daysInMonth())).startOf("day");
    if (billDate.isBefore(today.startOf("day"))) {
      billDate = billDate.add(1, "month").date(Math.min(sub.billing_day, billDate.daysInMonth()));
    }
    const diff = billDate.diff(today.startOf("day"), "day");
    if (diff >= 0 && diff <= daysAhead) {
      reminders.push({
        id: sub.id,
        name: sub.name,
        amount: sub.amount,
        billingDate: billDate.format("YYYY-MM-DD"),
        daysLeft: diff,
      });
    }
  }
  return reminders;
}

async function createExpenseRecord(db, userId, payload) {
  const category = await db.get(`SELECT id FROM categories WHERE id = ?`, payload.categoryId);
  if (!category) {
    throw new Error("Invalid categoryId");
  }
  const expenseDate = payload.expenseDate || dayjs().format("YYYY-MM-DD");
  const inserted = await db.run(
    `INSERT INTO expenses (
       user_id, amount, category_id, note, payment_method, expense_date, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    userId,
    payload.amount,
    payload.categoryId,
    payload.note || "",
    payload.paymentMethod || "",
    expenseDate,
    nowIso()
  );

  return db.get(
    `SELECT e.*, c.name AS category_name
     FROM expenses e
     LEFT JOIN categories c ON c.id = e.category_id
     WHERE e.id = ?`,
    inserted.lastID
  );
}

async function getEvaluatedChallenges(db, userId) {
  const rows = await db.all(
    `SELECT * FROM challenges
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 50`,
    userId
  );
  const result = [];
  for (const row of rows) {
    result.push(await evaluateChallenge(db, row, userId));
  }
  return result;
}

async function getTodayChallengeReminders(db, userId) {
  const challenges = await getEvaluatedChallenges(db, userId);
  const today = dayjs().startOf("day");
  return challenges
    .filter((c) => c.status === "active")
    .filter((c) => {
      const start = dayjs(c.start_date).startOf("day");
      const end = dayjs(c.end_date).startOf("day");
      return today.valueOf() >= start.valueOf() && today.valueOf() <= end.valueOf();
    })
    .filter((c) => !c.checkedToday)
    .map((c) => ({
      challengeId: c.id,
      title: c.title,
      message: `今天还没打卡：${c.title}`,
      streak: c.streak || 0,
    }));
}

async function getSplitBillsWithMembers(db, userId, limit = 50) {
  const bills = await db.all(
    `SELECT * FROM split_bills
     WHERE user_id = ?
     ORDER BY id DESC
     LIMIT ?`,
    userId,
    limit
  );
  if (bills.length === 0) return [];

  const billIds = bills.map((x) => Number(x.id));
  const placeholders = billIds.map(() => "?").join(",");
  const members = await db.all(
    `SELECT * FROM split_members
     WHERE split_bill_id IN (${placeholders})
     ORDER BY split_bill_id DESC, id ASC`,
    ...billIds
  );
  const group = new Map();
  for (const member of members) {
    const list = group.get(member.split_bill_id) || [];
    list.push({
      ...member,
      owe_amount: clampCurrency(member.amount - member.paid_amount),
    });
    group.set(member.split_bill_id, list);
  }

  return bills.map((bill) => ({
    ...bill,
    members: group.get(bill.id) || [],
  }));
}

function generateInviteCode() {
  return randomBytes(4).toString("hex").toUpperCase();
}

function toSavingsGoalView(row) {
  const target = Number(row.target_amount || 0);
  const current = Number(row.current_amount || 0);
  const progress = target > 0 ? Math.min(100, (current / target) * 100) : 0;
  return {
    ...row,
    progress: Number(progress.toFixed(1)),
    remaining_amount: clampCurrency(Math.max(0, target - current)),
  };
}

async function getHouseholdContext(db, userId, month = monthKey()) {
  const membership = await db.get(
    `SELECT hm.household_id, hm.role, h.name AS household_name, h.invite_code, h.owner_user_id
     FROM household_members hm
     JOIN households h ON h.id = hm.household_id
     WHERE hm.user_id = ?`,
    userId
  );
  if (!membership) return null;

  const members = await db.all(
    `SELECT hm.user_id, hm.role, hm.created_at, u.email, u.nickname
     FROM household_members hm
     JOIN users u ON u.id = hm.user_id
     WHERE hm.household_id = ?
     ORDER BY CASE WHEN hm.role = 'owner' THEN 0 ELSE 1 END, hm.created_at ASC`,
    membership.household_id
  );

  const { startDate, endDate } = monthRange(month);
  const spendRows = await db.all(
    `SELECT hm.user_id, COALESCE(SUM(e.amount), 0) AS total
     FROM household_members hm
     LEFT JOIN expenses e
       ON e.user_id = hm.user_id
      AND e.expense_date BETWEEN ? AND ?
     WHERE hm.household_id = ?
     GROUP BY hm.user_id`,
    startDate,
    endDate,
    membership.household_id
  );
  const spendMap = new Map(spendRows.map((x) => [Number(x.user_id), Number(x.total || 0)]));

  const memberViews = members.map((m) => ({
    userId: Number(m.user_id),
    role: m.role,
    email: m.email,
    nickname: m.nickname || "",
    joinedAt: m.created_at,
    monthSpent: clampCurrency(spendMap.get(Number(m.user_id)) || 0),
  }));

  return {
    householdId: Number(membership.household_id),
    name: membership.household_name,
    inviteCode: membership.invite_code,
    ownerUserId: Number(membership.owner_user_id),
    myRole: membership.role,
    members: memberViews,
    monthSpentTotal: clampCurrency(memberViews.reduce((sum, m) => sum + Number(m.monthSpent || 0), 0)),
  };
}

async function validateImageSignature(filePath) {
  const fd = await fsp.open(filePath, "r");
  const buffer = Buffer.alloc(16);
  try {
    await fd.read(buffer, 0, 16, 0);
  } finally {
    await fd.close();
  }
  const png = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const gif87 = buffer.subarray(0, 6).toString("ascii") === "GIF87a";
  const gif89 = buffer.subarray(0, 6).toString("ascii") === "GIF89a";
  const riff = buffer.subarray(0, 4).toString("ascii") === "RIFF";
  const webp = buffer.subarray(8, 12).toString("ascii") === "WEBP";
  return png || jpg || gif87 || gif89 || (riff && webp);
}

async function hasAcceptedUgcTerms(db, userId) {
  const row = await db.get(`SELECT accepted_ugc_terms_at FROM users WHERE id = ?`, userId);
  return Boolean(row?.accepted_ugc_terms_at);
}

async function assertCommunityWriteAllowed(db, req, res) {
  const role = await resolveUserRole(db, req.user.id, req.user.email);
  if (role.isSuspended) {
    res.status(403).json({ error: "Your community access is suspended" });
    return false;
  }
  return true;
}

function containsBlockedPhrase(input) {
  const blocked = ["色情", "约炮", "毒品", "诈骗", "杀人", "恐袭"];
  const text = String(input || "").toLowerCase();
  return blocked.find((x) => text.includes(x.toLowerCase())) || "";
}

function scoreSpamRisk(inputText) {
  const text = String(inputText || "");
  let score = 0;

  const linkCount = (text.match(/https?:\/\//gi) || []).length;
  const mentionCount = (text.match(/[@#]/g) || []).length;
  const repeatPunct = /([!?。,.，])\1{4,}/.test(text);
  const repeatWord = /(.)\1{8,}/.test(text);
  const digits = (text.match(/\d/g) || []).length;

  if (linkCount >= 2) score += 4;
  if (mentionCount >= 12) score += 2;
  if (repeatPunct) score += 2;
  if (repeatWord) score += 4;
  if (digits > Math.max(8, Math.floor(text.length * 0.5))) score += 2;
  if (text.length < 5) score += 1;
  if (containsBlockedPhrase(text)) score += 6;

  const riskLevel = score >= 8 ? "high" : score >= 4 ? "medium" : "low";
  return { spamScore: score, riskLevel };
}

async function logModerationAction(db, adminUserId, targetType, targetId, action, note = "") {
  await db.run(
    `INSERT INTO community_moderation_actions
      (admin_user_id, target_type, target_id, action, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    adminUserId,
    targetType,
    targetId,
    action,
    note || "",
    nowIso()
  );
}

function toBase64(input) {
  if (!input) return "";
  return Buffer.from(input).toString("base64");
}

function fromBase64(input) {
  return Buffer.from(String(input || ""), "base64");
}

function buildPasskeyUserId() {
  return randomBytes(32).toString("base64url");
}

async function ensureWebauthnUserId(db, userId) {
  const row = await db.get(`SELECT webauthn_user_id FROM users WHERE id = ?`, userId);
  if (row?.webauthn_user_id) return row.webauthn_user_id;
  const webauthnUserId = buildPasskeyUserId();
  await db.run(`UPDATE users SET webauthn_user_id = ?, updated_at = ? WHERE id = ?`, webauthnUserId, nowIso(), userId);
  return webauthnUserId;
}

async function saveChallenge(db, userId, purpose, challenge, ttlSeconds = 300) {
  const expiresAt = dayjs().add(ttlSeconds, "second").toISOString();
  await db.run(
    `INSERT INTO webauthn_challenges (user_id, purpose, challenge, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    userId,
    purpose,
    challenge,
    expiresAt,
    nowIso()
  );
}

async function consumeChallenge(db, userId, purpose) {
  const row = await db.get(
    `SELECT id, challenge, expires_at
     FROM webauthn_challenges
     WHERE user_id = ? AND purpose = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
    userId,
    purpose
  );
  if (!row) return null;
  await db.run(`DELETE FROM webauthn_challenges WHERE id = ?`, row.id);
  if (dayjs(row.expires_at).isBefore(dayjs())) return null;
  return row.challenge;
}

async function cleanupExpiredChallenges(db) {
  await db.run(`DELETE FROM webauthn_challenges WHERE expires_at <= ?`, nowIso());
}

async function getAdminUserIds(db) {
  const byFlag = await db.all(`SELECT id FROM users WHERE is_admin = 1`);
  const ids = new Set(byFlag.map((x) => Number(x.id)));
  if (ADMIN_EMAILS.length > 0) {
    const placeholders = ADMIN_EMAILS.map(() => "?").join(",");
    const byEmail = await db.all(`SELECT id FROM users WHERE lower(email) IN (${placeholders})`, ...ADMIN_EMAILS);
    for (const row of byEmail) ids.add(Number(row.id));
  }
  return [...ids];
}

async function createModerationAlert(db, data) {
  const ts = nowIso();
  const inserted = await db.run(
    `INSERT INTO moderation_alerts
       (source_type, source_id, severity, title, summary, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
    data.sourceType,
    data.sourceId,
    data.severity,
    data.title,
    data.summary,
    ts,
    ts
  );
  return db.get(`SELECT * FROM moderation_alerts WHERE id = ?`, inserted.lastID);
}

async function saveNotificationEvent(db, payload) {
  await db.run(
    `INSERT INTO notification_events
      (user_id, type, title, body, payload_json, status, error, sent_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    payload.userId || null,
    payload.type,
    payload.title,
    payload.body,
    payload.payloadJson ? JSON.stringify(payload.payloadJson) : null,
    payload.status,
    payload.error || null,
    payload.sentAt || null,
    nowIso()
  );
}

async function sendPushToUser(db, userId, notification, meta = {}) {
  if (!PUSH_ENABLED) return { delivered: 0, skipped: true };

  const rows = await db.all(
    `SELECT id, endpoint, keys_p256dh, keys_auth
     FROM push_subscriptions
     WHERE user_id = ?`,
    userId
  );
  if (rows.length === 0) return { delivered: 0, skipped: true };

  let delivered = 0;
  const sentAt = nowIso();
  for (const row of rows) {
    const subscription = {
      endpoint: row.endpoint,
      keys: {
        p256dh: row.keys_p256dh,
        auth: row.keys_auth,
      },
    };
    try {
      await webpush.sendNotification(subscription, JSON.stringify(notification));
      delivered += 1;
      await db.run(
        `UPDATE push_subscriptions
         SET last_success_at = ?, last_error = NULL, updated_at = ?
         WHERE id = ?`,
        sentAt,
        sentAt,
        row.id
      );
    } catch (error) {
      const statusCode = Number(error?.statusCode || 0);
      const message = String(error?.message || "push_send_failed").slice(0, 400);
      if (statusCode === 404 || statusCode === 410) {
        await db.run(`DELETE FROM push_subscriptions WHERE id = ?`, row.id);
      } else {
        await db.run(
          `UPDATE push_subscriptions SET last_error = ?, updated_at = ? WHERE id = ?`,
          message,
          nowIso(),
          row.id
        );
      }
    }
  }

  await saveNotificationEvent(db, {
    userId,
    type: meta.type || "generic",
    title: notification.title || meta.title || "Notification",
    body: notification.body || meta.body || "",
    payloadJson: notification,
    status: delivered > 0 ? "sent" : "failed",
    sentAt: delivered > 0 ? sentAt : null,
    error: delivered > 0 ? null : "no_valid_subscription",
  });

  return { delivered, skipped: false };
}

async function sendPushToAdmins(db, notification, meta = {}) {
  const adminIds = await getAdminUserIds(db);
  let total = 0;
  for (const adminId of adminIds) {
    const sent = await sendPushToUser(db, adminId, notification, meta);
    total += Number(sent.delivered || 0);
  }
  return { delivered: total, adminCount: adminIds.length };
}

async function recordJobRun(db, jobName, status, durationMs, details = "") {
  await db.run(
    `INSERT INTO job_runs (job_name, status, duration_ms, details, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    jobName,
    status,
    durationMs,
    String(details || "").slice(0, 1200),
    nowIso()
  );
}

async function syncPlaidItemTransactions(db, userId, item) {
  let cursor = item.cursor || null;
  let hasMore = true;
  let added = 0;
  let modified = 0;
  let removed = 0;

  while (hasMore) {
    const syncResp = await plaidClient.transactionsSync({
      access_token: item.access_token,
      cursor: cursor || undefined,
    });
    const data = syncResp.data;

    for (const tx of data.added || []) {
      await db.run(
        `INSERT INTO plaid_transactions
           (user_id, item_id, transaction_id, account_id, amount, iso_currency_code, name, merchant_name, category_json, pending, transaction_date, raw_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(transaction_id) DO UPDATE SET
           account_id = excluded.account_id,
           amount = excluded.amount,
           iso_currency_code = excluded.iso_currency_code,
           name = excluded.name,
           merchant_name = excluded.merchant_name,
           category_json = excluded.category_json,
           pending = excluded.pending,
           transaction_date = excluded.transaction_date,
           raw_json = excluded.raw_json,
           updated_at = excluded.updated_at`,
        userId,
        item.item_id,
        tx.transaction_id,
        tx.account_id,
        Number(tx.amount || 0),
        tx.iso_currency_code || null,
        tx.name || "",
        tx.merchant_name || null,
        tx.category ? JSON.stringify(tx.category) : null,
        tx.pending ? 1 : 0,
        tx.date || null,
        JSON.stringify(tx),
        nowIso(),
        nowIso()
      );
      added += 1;
    }

    for (const tx of data.modified || []) {
      await db.run(
        `UPDATE plaid_transactions
         SET amount = ?, iso_currency_code = ?, name = ?, merchant_name = ?, category_json = ?, pending = ?, transaction_date = ?, raw_json = ?, updated_at = ?
         WHERE transaction_id = ? AND user_id = ?`,
        Number(tx.amount || 0),
        tx.iso_currency_code || null,
        tx.name || "",
        tx.merchant_name || null,
        tx.category ? JSON.stringify(tx.category) : null,
        tx.pending ? 1 : 0,
        tx.date || null,
        JSON.stringify(tx),
        nowIso(),
        tx.transaction_id,
        userId
      );
      modified += 1;
    }

    for (const tx of data.removed || []) {
      await db.run(
        `DELETE FROM plaid_transactions WHERE transaction_id = ? AND user_id = ?`,
        tx.transaction_id,
        userId
      );
      removed += 1;
    }

    cursor = data.next_cursor || cursor;
    hasMore = Boolean(data.has_more);
  }

  await db.run(
    `UPDATE plaid_items SET cursor = ?, updated_at = ? WHERE id = ?`,
    cursor,
    nowIso(),
    item.id
  );
  return { itemId: item.item_id, added, modified, removed, cursor };
}

function pickRecurringArray(data, snakeKey, camelKey) {
  if (Array.isArray(data?.[snakeKey])) return data[snakeKey];
  if (Array.isArray(data?.[camelKey])) return data[camelKey];
  return [];
}

function normalizeRecurringStream(stream, direction) {
  const amount = Number(
    stream.last_amount ??
      stream.lastAmount ??
      stream.average_amount ??
      stream.averageAmount ??
      0
  );
  const avgAmount = Number(stream.average_amount ?? stream.averageAmount ?? amount ?? 0);
  const txnIds = stream.transaction_ids || stream.transactionIds || [];
  return {
    streamId: String(stream.stream_id || stream.streamId || ""),
    accountId: stream.account_id || stream.accountId || null,
    description: stream.description || "",
    merchantName: stream.merchant_name || stream.merchantName || null,
    category: stream.personal_finance_category?.primary || stream.category || null,
    frequency: stream.frequency || "UNKNOWN",
    firstDate: stream.first_date || stream.firstDate || null,
    lastDate: stream.last_date || stream.lastDate || null,
    predictedNextDate: stream.predicted_next_date || stream.predictedNextDate || null,
    status: stream.status || "UNKNOWN",
    lastAmount: Number.isFinite(amount) ? Math.abs(amount) : 0,
    averageAmount: Number.isFinite(avgAmount) ? Math.abs(avgAmount) : 0,
    transactionIds: Array.isArray(txnIds) ? txnIds : [],
    direction,
    raw: stream,
  };
}

async function syncPlaidRecurringStreamsForItem(db, userId, item) {
  if (!PLAID_ENABLED || !plaidClient) return { itemId: item.item_id, outflow: 0, inflow: 0 };
  const recurringResp = await plaidClient.transactionsRecurringGet({
    access_token: item.access_token,
  });
  const data = recurringResp.data || {};
  const inflowStreams = pickRecurringArray(data, "inflow_streams", "inflowStreams").map((x) =>
    normalizeRecurringStream(x, "inflow")
  );
  const outflowStreams = pickRecurringArray(data, "outflow_streams", "outflowStreams").map((x) =>
    normalizeRecurringStream(x, "outflow")
  );
  const allStreams = [...inflowStreams, ...outflowStreams];
  const seen = new Set();
  const ts = nowIso();

  for (const stream of allStreams) {
    if (!stream.streamId) continue;
    seen.add(stream.streamId);
    await db.run(
      `INSERT INTO plaid_recurring_streams
        (user_id, item_id, account_id, stream_id, direction, description, merchant_name, category, frequency, first_date, last_date, predicted_next_date, last_amount, average_amount, is_active, raw_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
       ON CONFLICT(stream_id) DO UPDATE SET
        user_id = excluded.user_id,
        item_id = excluded.item_id,
        account_id = excluded.account_id,
        direction = excluded.direction,
        description = excluded.description,
        merchant_name = excluded.merchant_name,
        category = excluded.category,
        frequency = excluded.frequency,
        first_date = excluded.first_date,
        last_date = excluded.last_date,
        predicted_next_date = excluded.predicted_next_date,
        last_amount = excluded.last_amount,
        average_amount = excluded.average_amount,
        is_active = 1,
        raw_json = excluded.raw_json,
        updated_at = excluded.updated_at`,
      userId,
      item.item_id,
      stream.accountId,
      stream.streamId,
      stream.direction,
      stream.description,
      stream.merchantName,
      stream.category,
      stream.frequency,
      stream.firstDate,
      stream.lastDate,
      stream.predictedNextDate,
      stream.lastAmount,
      stream.averageAmount,
      JSON.stringify(stream.raw),
      ts,
      ts
    );
  }

  const existing = await db.all(`SELECT stream_id FROM plaid_recurring_streams WHERE user_id = ? AND item_id = ?`, userId, item.item_id);
  for (const row of existing) {
    if (!seen.has(row.stream_id)) {
      await db.run(
        `UPDATE plaid_recurring_streams
         SET is_active = 0, updated_at = ?
         WHERE stream_id = ?`,
        ts,
        row.stream_id
      );
    }
  }

  return {
    itemId: item.item_id,
    outflow: outflowStreams.length,
    inflow: inflowStreams.length,
  };
}

async function syncAllPlaidRecurringStreams(db, userId) {
  const items = await db.all(`SELECT * FROM plaid_items WHERE user_id = ? AND is_active = 1 ORDER BY id ASC`, userId);
  let outflow = 0;
  let inflow = 0;
  for (const item of items) {
    const one = await syncPlaidRecurringStreamsForItem(db, userId, item);
    outflow += Number(one.outflow || 0);
    inflow += Number(one.inflow || 0);
  }
  return { itemCount: items.length, outflow, inflow };
}

async function getOverdraftRiskForecast(db, userId, days = 7, persist = false) {
  const windowDays = Math.max(1, Math.min(30, Number(days || 7)));
  const today = dayjs().startOf("day");
  const endDate = today.add(windowDays, "day");
  const endStr = endDate.format("YYYY-MM-DD");

  const accounts = await db.all(
    `SELECT balances_json, subtype, name
     FROM plaid_accounts
     WHERE user_id = ?`,
    userId
  );
  let availableBalance = 0;
  for (const row of accounts) {
    let balances = {};
    try {
      balances = row.balances_json ? JSON.parse(row.balances_json) : {};
    } catch (_error) {
      balances = {};
    }
    const available = Number(balances.available);
    const current = Number(balances.current);
    const chosen = Number.isFinite(available) ? available : current;
    if (Number.isFinite(chosen)) availableBalance += chosen;
  }

  const recurringRows = await db.all(
    `SELECT *
     FROM plaid_recurring_streams
     WHERE user_id = ?
       AND is_active = 1
       AND direction = 'outflow'
       AND predicted_next_date IS NOT NULL
       AND predicted_next_date <= ?
     ORDER BY predicted_next_date ASC`,
    userId,
    endStr
  );
  const recurringOutflow = recurringRows.reduce((sum, x) => sum + Number(x.last_amount || x.average_amount || 0), 0);

  const subscriptionReminders = await getSubscriptionReminders(db, userId, windowDays);
  const subscriptionOutflow = subscriptionReminders.reduce((sum, x) => sum + Number(x.amount || 0), 0);

  const recentStart = today.subtract(30, "day").format("YYYY-MM-DD");
  const recentEnd = today.subtract(1, "day").format("YYYY-MM-DD");
  const spendRow = await db.get(
    `SELECT COALESCE(SUM(amount), 0) AS total
     FROM expenses
     WHERE user_id = ?
       AND expense_date BETWEEN ? AND ?`,
    userId,
    recentStart,
    recentEnd
  );
  const dailyAverageSpend = clampCurrency(Number(spendRow?.total || 0) / 30);
  const variableOutflow = clampCurrency(dailyAverageSpend * windowDays);

  const projectedOutflow = clampCurrency(recurringOutflow + subscriptionOutflow + variableOutflow);
  const projectedRemaining = clampCurrency(availableBalance - projectedOutflow);
  const level = projectedRemaining < 0 ? "high" : projectedRemaining < Math.max(100, availableBalance * 0.1) ? "medium" : "low";

  const topDrivers = [];
  for (const row of recurringRows.slice(0, 3)) {
    topDrivers.push({
      source: "plaid_recurring",
      label: row.merchant_name || row.description || "Recurring outflow",
      amount: clampCurrency(Number(row.last_amount || row.average_amount || 0)),
      dueDate: row.predicted_next_date,
    });
  }
  for (const row of subscriptionReminders.slice(0, 3 - topDrivers.length)) {
    topDrivers.push({
      source: "manual_subscription",
      label: row.name,
      amount: clampCurrency(Number(row.amount || 0)),
      dueDate: row.billingDate,
    });
  }

  const payload = {
    days: windowDays,
    asOf: nowIso(),
    availableBalance: clampCurrency(availableBalance),
    projectedOutflow,
    projectedRemaining,
    recurringOutflow: clampCurrency(recurringOutflow),
    subscriptionOutflow: clampCurrency(subscriptionOutflow),
    variableOutflow,
    dailyAverageSpend,
    level,
    topDrivers,
  };
  if (persist) {
    await db.run(
      `INSERT INTO risk_snapshots (user_id, scope, payload_json, created_at)
       VALUES (?, 'overdraft_forecast', ?, ?)`,
      userId,
      JSON.stringify(payload),
      nowIso()
    );
  }
  return payload;
}

const registerSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(8).max(72),
  nickname: z.string().max(60).optional(),
  website: z.string().max(120).optional(),
  formStartedAt: z.coerce.number().int().optional(),
  challengeToken: z.string().max(3000).optional(),
  challengeAnswer: z.string().max(60).optional(),
});

const loginSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(8).max(72),
});

const budgetSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  totalBudget: z.coerce.number().positive(),
  foodBudget: z.coerce.number().nonnegative().optional(),
  shoppingBudget: z.coerce.number().nonnegative().optional(),
  entertainmentBudget: z.coerce.number().nonnegative().optional(),
  transportBudget: z.coerce.number().nonnegative().optional(),
});

const expenseSchema = z.object({
  amount: z.coerce.number().positive(),
  categoryId: z.coerce.number().int().positive(),
  note: z.string().max(120).optional().default(""),
  paymentMethod: z.string().max(30).optional().default(""),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const voiceParseSchema = z.object({
  text: z.string().min(1).max(300),
  save: z.boolean().optional().default(false),
});

const wishlistSchema = z.object({
  itemName: z.string().min(1).max(80),
  price: z.coerce.number().positive(),
  isNeed: z.boolean().optional().default(false),
  reason: z.string().max(200).optional().default(""),
  expectedFrequency: z.string().max(50).optional().default("偶尔"),
  cooldownHours: z.coerce.number().int().min(1).max(168).optional().default(48),
});

const subscriptionSchema = z.object({
  name: z.string().min(1).max(80),
  amount: z.coerce.number().positive(),
  cycle: z.enum(["monthly", "yearly"]).optional().default("monthly"),
  billingDay: z.coerce.number().int().min(1).max(31),
  lastUsedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const splitSchema = z.object({
  title: z.string().min(1).max(80),
  totalAmount: z.coerce.number().positive(),
  splitMode: z.enum(["equal", "custom"]).default("equal"),
  members: z
    .array(
      z.object({
        name: z.string().min(1).max(40),
        amount: z.coerce.number().nonnegative().optional(),
        paidAmount: z.coerce.number().nonnegative().optional().default(0),
      })
    )
    .min(2),
});

const challengeSchema = z.object({
  type: z.enum(["no_takeout_days", "milk_tea_budget", "no_impulse_buy"]),
  title: z.string().min(1).max(80),
  targetValue: z.coerce.number().positive(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const savingsGoalSchema = z.object({
  name: z.string().min(1).max(80),
  targetAmount: z.coerce.number().positive(),
  currentAmount: z.coerce.number().nonnegative().optional().default(0),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const priceWatchSchema = z.object({
  itemName: z.string().min(1).max(120),
  source: z.string().max(120).optional().default(""),
  targetPrice: z.coerce.number().positive(),
  currentPrice: z.coerce.number().positive().optional(),
});

const impulseGuardSchema = z.object({
  itemName: z.string().min(1).max(120),
  price: z.coerce.number().positive(),
  threshold: z.coerce.number().positive(),
  coolingHours: z.coerce.number().int().min(1).max(720).optional().default(24),
  note: z.string().max(200).optional().default(""),
});

const householdCreateSchema = z.object({
  name: z.string().min(1).max(80),
});

const householdJoinSchema = z.object({
  inviteCode: z.string().min(4).max(40),
});

const dataSharingConsentSchema = z.object({
  providerName: z.string().min(1).max(120),
  purpose: z.string().max(200).optional().default(""),
  scopes: z.array(z.string().min(1).max(80)).min(1).max(20),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const challengeCheckinSchema = z.object({
  checkinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  note: z.string().max(120).optional().default(""),
});

const communityPostSchema = z.object({
  title: z.string().min(1).max(80),
  content: z.string().min(1).max(1200),
});

const communityReportSchema = z.object({
  targetPostId: z.coerce.number().int().positive().optional(),
  targetUserId: z.coerce.number().int().positive().optional(),
  reason: z.string().min(1).max(80),
  note: z.string().max(300).optional().default(""),
});

const communityBlockSchema = z.object({
  blockedUserId: z.coerce.number().int().positive(),
});

const communityTermsSchema = z.object({
  accepted: z.boolean(),
});

const communityCommentSchema = z.object({
  content: z.string().min(1).max(500),
});

const adminReportActionSchema = z.object({
  action: z.enum(["dismiss", "hide_post", "suspend_user"]),
  note: z.string().max(300).optional().default(""),
});

const adminPostActionSchema = z.object({
  action: z.enum(["hide", "restore", "hard_delete"]),
});

const adminUserActionSchema = z.object({
  action: z.enum(["suspend", "unsuspend", "grant_admin", "revoke_admin"]),
});

const adminBulkReportActionSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(100),
  action: z.enum(["dismiss", "hide_post", "suspend_user"]),
  note: z.string().max(300).optional().default(""),
  dryRun: z.boolean().optional().default(false),
});

const adminBulkPostActionSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(100),
  action: z.enum(["hide", "restore", "hard_delete"]),
  dryRun: z.boolean().optional().default(false),
});

const adminBulkAlertActionSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(100),
  status: z.enum(["open", "seen", "resolved"]),
  dryRun: z.boolean().optional().default(false),
});

const adminBulkUserActionSchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(100),
  action: z.enum(["suspend", "unsuspend", "grant_admin", "revoke_admin"]),
  dryRun: z.boolean().optional().default(false),
});

const adminRunJobSchema = z.object({
  jobName: z.enum([
    "subscription_reminder_daily",
    "challenge_reminder_daily",
    "moderation_digest_hourly",
    "sqlite_maintenance_daily",
  ]),
});

const pushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url().max(1000),
    keys: z.object({
      p256dh: z.string().min(10).max(400),
      auth: z.string().min(5).max(200),
    }),
  }),
});

const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
});

const pushTestSchema = z.object({
  title: z.string().min(1).max(80).optional(),
  body: z.string().min(1).max(200).optional(),
  url: z.string().max(300).optional(),
});

const passkeyRegisterVerifySchema = z.object({
  response: z.any(),
});

const passkeyAuthStartSchema = z.object({
  email: z.string().email().max(120),
});

const passkeyAuthVerifySchema = z.object({
  email: z.string().email().max(120),
  response: z.any(),
});

const alertStatusSchema = z.object({
  status: z.enum(["open", "seen", "resolved"]),
});

const adminAiConfigUpdateSchema = z.object({
  provider: z.string().min(1).max(40).optional(),
  baseUrl: z.string().url().max(300).optional(),
  model: z.string().min(1).max(120).optional(),
  apiKey: z.string().min(1).max(400).optional(),
  clearApiKey: z.boolean().optional(),
}).superRefine((payload, ctx) => {
  if (payload.clearApiKey && payload.apiKey) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "clearApiKey and apiKey cannot be provided together",
      path: ["clearApiKey"],
    });
  }
});

const plaidLinkTokenSchema = z.object({
  institutionName: z.string().max(120).optional(),
});

const plaidExchangeSchema = z.object({
  publicToken: z.string().min(10),
  institutionName: z.string().max(120).optional(),
});

const deleteAccountSchema = z.object({
  confirmText: z.string().min(1),
  password: z.string().min(8).max(72).optional(),
});

app.get(
  "/api/health",
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    await db.get(`SELECT 1 AS ok`);
    res.json({ ok: true, ts: nowIso() });
  })
);

app.get(
  "/metrics",
  asyncHandler(async (req, res) => {
    if (!METRICS_ENABLED) return res.status(404).send("Not Found");
    if (METRICS_REQUIRE_TOKEN && !METRICS_TOKEN) {
      return res.status(503).send("Metrics token is required in this environment");
    }
    if (METRICS_TOKEN) {
      const authHeader = String(req.headers.authorization || "");
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : "";
      if (token !== METRICS_TOKEN) {
        return res.status(401).send("Unauthorized");
      }
    }
    res.set("Content-Type", metricsRegister.contentType);
    res.send(await metricsRegister.metrics());
  })
);

app.get(
  "/api/system/capabilities",
  asyncHandler(async (_req, res) => {
    res.json({
      pushEnabled: PUSH_ENABLED,
      passkeyEnabled: PASSKEY_ENABLED,
      jobsEnabled: JOBS_ENABLED,
      metricsEnabled: METRICS_ENABLED,
      metricsTokenProtected: Boolean(METRICS_TOKEN),
      metricsRequireToken: METRICS_REQUIRE_TOKEN,
      plaidEnabled: PLAID_ENABLED,
      plaidRefreshEnabled: PLAID_REFRESH_ENABLED,
      savingsGoalsEnabled: true,
      priceWatchEnabled: true,
      impulseGuardEnabled: true,
      householdEnabled: true,
      plaidRecurringEnabled: PLAID_ENABLED,
      overdraftForecastEnabled: true,
      dataSharingCenterEnabled: true,
      aiAssistantConfigurable: true,
      registerBotDefenseEnabled: REGISTER_BOT_DEFENSE_ENABLED,
      passkeyRpId: PASSKEY_RP_ID,
      passkeyOrigin: PASSKEY_ORIGIN,
      appOrigin: APP_ORIGIN,
      now: nowIso(),
    });
  })
);

app.get(
  "/api/auth/register/challenge",
  registerChallengeLimiter,
  asyncHandler(async (_req, res) => {
    if (!REGISTER_BOT_DEFENSE_ENABLED) {
      return res.json({ enabled: false });
    }
    return res.json({
      enabled: true,
      ...createRegisterChallenge(),
    });
  })
);

app.post(
  "/api/auth/register",
  registerLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = registerSchema.parse(req.body);
    const email = payload.email.trim().toLowerCase();
    const ip = clientIp(req).slice(0, 90);
    const websiteTrap = String(payload.website || "").trim();
    if (websiteTrap) {
      await logAuthEvent(db, req, {
        email,
        type: "register",
        result: "failed",
        details: "bot_honeypot_triggered",
      });
      return res.status(400).json({ error: "Invalid registration request" });
    }
    const attemptsByIp10m = await getRecentRegisterIpCount(db, ip, 10, "all");
    if (attemptsByIp10m >= REGISTER_MAX_ATTEMPTS_PER_IP_10M) {
      await logAuthEvent(db, req, {
        email,
        type: "register",
        result: "failed",
        details: "ip_register_rate_limited_10m",
      });
      return res.status(429).json({ error: "Too many registration attempts. Please retry later." });
    }
    const successByIp1h = await getRecentRegisterIpCount(db, ip, 60, "success");
    if (successByIp1h >= REGISTER_MAX_SUCCESS_PER_IP_1H) {
      await logAuthEvent(db, req, {
        email,
        type: "register",
        result: "failed",
        details: "ip_register_success_limited_1h",
      });
      return res.status(429).json({ error: "Registration limit reached for this network. Please retry later." });
    }
    if (REGISTER_BOT_DEFENSE_ENABLED) {
      const startedAt = Number(payload.formStartedAt || 0);
      if (startedAt > 0) {
        const elapsed = Date.now() - startedAt;
        if (elapsed >= 0 && elapsed < REGISTER_FORM_MIN_FILL_MS) {
          await logAuthEvent(db, req, {
            email,
            type: "register",
            result: "failed",
            details: `bot_fast_submit_${elapsed}ms`,
          });
          return res.status(429).json({ error: "Please complete the registration form more carefully." });
        }
      }
      const challengeCheck = validateRegisterChallenge(payload.challengeToken, payload.challengeAnswer);
      if (!challengeCheck.ok) {
        await logAuthEvent(db, req, {
          email,
          type: "register",
          result: "failed",
          details: challengeCheck.reason,
        });
        return res.status(400).json({ error: "Registration challenge failed" });
      }
    }
    const passwordHash = await bcrypt.hash(payload.password, 10);
    const nickname = payload.nickname?.trim() || email.split("@")[0];
    const ts = nowIso();

    try {
      const inserted = await db.run(
        `INSERT INTO users (email, password_hash, nickname, currency, monthly_budget, created_at, updated_at)
         VALUES (?, ?, ?, 'CNY', 0, ?, ?)`,
        email,
        passwordHash,
        nickname,
        ts,
        ts
      );
      const user = await db.get(
        `SELECT id, email, nickname, currency, monthly_budget, accepted_ugc_terms_at, is_admin, is_suspended
         FROM users WHERE id = ?`,
        inserted.lastID
      );
      const withRole = {
        ...user,
        is_admin: Number(user.is_admin || 0) === 1 || isAdminEmail(user.email) ? 1 : 0,
      };
      const token = signToken(withRole);
      await logAuthEvent(db, req, {
        userId: withRole.id,
        email: withRole.email,
        type: "register",
        result: "success",
      });
      return res.status(201).json({ token, user: withRole });
    } catch (error) {
      if (String(error.message || "").includes("UNIQUE")) {
        await logAuthEvent(db, req, {
          email,
          type: "register",
          result: "failed",
          details: "email_already_registered",
        });
        return res.status(409).json({ error: "Email already registered" });
      }
      throw error;
    }
  })
);

app.post(
  "/api/auth/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = loginSchema.parse(req.body);
    const email = payload.email.trim().toLowerCase();
    const recentFailCount = await getRecentAuthFailCount(db, email, 15);
    if (recentFailCount >= 8) {
      await logAuthEvent(db, req, {
        email,
        type: "login",
        result: "failed",
        details: "temporary_lock_15m",
      });
      return res.status(429).json({ error: "Too many failed attempts. Please retry later." });
    }
    const user = await db.get(`SELECT * FROM users WHERE email = ?`, email);
    if (!user || !user.password_hash) {
      await logAuthEvent(db, req, {
        email,
        type: "login",
        result: "failed",
        details: "invalid_credentials",
      });
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const ok = await bcrypt.compare(payload.password, user.password_hash);
    if (!ok) {
      await logAuthEvent(db, req, {
        userId: user.id,
        email,
        type: "login",
        result: "failed",
        details: "invalid_credentials",
      });
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const safeUser = {
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      currency: user.currency,
      monthly_budget: user.monthly_budget,
      accepted_ugc_terms_at: user.accepted_ugc_terms_at || null,
      is_admin: Number(user.is_admin || 0),
      is_suspended: Number(user.is_suspended || 0),
    };
    safeUser.is_admin = Number(safeUser.is_admin || 0) === 1 || isAdminEmail(safeUser.email) ? 1 : 0;
    const token = signToken(safeUser);
    await logAuthEvent(db, req, {
      userId: safeUser.id,
      email,
      type: "login",
      result: "success",
    });
    return res.json({ token, user: safeUser });
  })
);

app.post(
  "/api/auth/passkey/options",
  authLimiter,
  asyncHandler(async (req, res) => {
    if (!PASSKEY_ENABLED) return res.status(503).json({ error: "Passkey is disabled" });
    const db = await getDb();
    const payload = passkeyAuthStartSchema.parse(req.body || {});
    const email = payload.email.trim().toLowerCase();
    const recentFailCount = await getRecentAuthFailCount(db, email, 15);
    if (recentFailCount >= 8) {
      await logAuthEvent(db, req, {
        email,
        type: "passkey_login",
        result: "failed",
        details: "temporary_lock_15m",
      });
      return res.status(429).json({ error: "Too many failed attempts. Please retry later." });
    }
    const user = await db.get(`SELECT id FROM users WHERE email = ?`, email);
    if (!user) {
      await logAuthEvent(db, req, {
        email,
        type: "passkey_login",
        result: "failed",
        details: "user_not_found",
      });
      return res.status(404).json({ error: "User not found" });
    }

    await cleanupExpiredChallenges(db);
    const credentials = await db.all(
      `SELECT credential_id, transports
       FROM webauthn_credentials
       WHERE user_id = ?`,
      user.id
    );
    if (credentials.length === 0) {
      await logAuthEvent(db, req, {
        userId: user.id,
        email,
        type: "passkey_login",
        result: "failed",
        details: "credential_not_found",
      });
      return res.status(400).json({ error: "No passkey registered for this account" });
    }

    const options = await generateAuthenticationOptions({
      rpID: PASSKEY_RP_ID,
      userVerification: "preferred",
      allowCredentials: credentials.map((x) => ({
        id: x.credential_id,
        transports: x.transports ? JSON.parse(x.transports) : undefined,
      })),
    });
    await saveChallenge(db, user.id, "passkey_auth_login", options.challenge, 300);
    res.json(options);
  })
);

app.post(
  "/api/auth/passkey/verify",
  authLimiter,
  asyncHandler(async (req, res) => {
    if (!PASSKEY_ENABLED) return res.status(503).json({ error: "Passkey is disabled" });
    const db = await getDb();
    const payload = passkeyAuthVerifySchema.parse(req.body || {});
    const email = payload.email.trim().toLowerCase();
    const user = await db.get(
      `SELECT id, email, nickname, currency, monthly_budget, accepted_ugc_terms_at, is_admin, is_suspended
       FROM users WHERE email = ?`,
      email
    );
    if (!user) {
      await logAuthEvent(db, req, {
        email,
        type: "passkey_login",
        result: "failed",
        details: "user_not_found",
      });
      return res.status(404).json({ error: "User not found" });
    }

    const credentialId = String(payload.response?.id || "");
    const credential = await db.get(
      `SELECT * FROM webauthn_credentials
       WHERE user_id = ? AND credential_id = ?`,
      user.id,
      credentialId
    );
    if (!credential) {
      await logAuthEvent(db, req, {
        userId: user.id,
        email,
        type: "passkey_login",
        result: "failed",
        details: "credential_not_found",
      });
      return res.status(400).json({ error: "Credential not found" });
    }

    const expectedChallenge = await consumeChallenge(db, user.id, "passkey_auth_login");
    if (!expectedChallenge) {
      await logAuthEvent(db, req, {
        userId: user.id,
        email,
        type: "passkey_login",
        result: "failed",
        details: "challenge_expired",
      });
      return res.status(400).json({ error: "Passkey challenge expired, retry" });
    }

    const verification = await verifyAuthenticationResponse({
      response: payload.response,
      expectedChallenge,
      expectedOrigin: PASSKEY_EXPECTED_ORIGINS,
      expectedRPID: PASSKEY_RP_ID,
      requireUserVerification: false,
      credential: {
        id: credential.credential_id,
        publicKey: fromBase64(credential.public_key),
        counter: Number(credential.counter || 0),
        transports: credential.transports ? JSON.parse(credential.transports) : undefined,
      },
    });

    if (!verification.verified) {
      await logAuthEvent(db, req, {
        userId: user.id,
        email,
        type: "passkey_login",
        result: "failed",
        details: "verification_failed",
      });
      return res.status(401).json({ error: "Passkey verification failed" });
    }

    await db.run(
      `UPDATE webauthn_credentials
       SET counter = ?, last_used_at = ?
       WHERE id = ?`,
      Number(verification.authenticationInfo.newCounter || credential.counter || 0),
      nowIso(),
      credential.id
    );

    user.is_admin = Number(user.is_admin || 0) === 1 || isAdminEmail(user.email) ? 1 : 0;
    const token = signToken(user);
    await logAuthEvent(db, req, {
      userId: user.id,
      email,
      type: "passkey_login",
      result: "success",
    });
    res.json({ token, user });
  })
);

app.post(
  "/api/plaid/webhook",
  asyncHandler(async (req, res) => {
    if (!PLAID_ENABLED || !plaidClient) return res.status(503).json({ error: "Plaid is not configured" });
    if (PLAID_WEBHOOK_AUTH_TOKEN) {
      const authHeader = String(req.headers.authorization || "");
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
      if (token !== PLAID_WEBHOOK_AUTH_TOKEN) return res.status(401).json({ error: "Unauthorized webhook" });
    }

    const db = await getDb();
    const webhookType = String(req.body?.webhook_type || "");
    const webhookCode = String(req.body?.webhook_code || "");
    const itemId = String(req.body?.item_id || "");

    if (webhookType === "TRANSACTIONS" && webhookCode === "SYNC_UPDATES_AVAILABLE" && itemId) {
      const item = await db.get(`SELECT * FROM plaid_items WHERE item_id = ? AND is_active = 1`, itemId);
      if (item) {
        try {
          await runNamedJob("plaid_sync_webhook", async () => {
            const result = await syncPlaidItemTransactions(db, Number(item.user_id), item);
            const recurring = await syncPlaidRecurringStreamsForItem(db, Number(item.user_id), item);
            return `item=${result.itemId};added=${result.added};modified=${result.modified};removed=${result.removed};rec_outflow=${recurring.outflow};rec_inflow=${recurring.inflow}`;
          });
        } catch (error) {
          console.error("[plaid webhook sync failed]", error);
        }
      }
    }

    if (webhookType === "TRANSACTIONS" && webhookCode === "RECURRING_TRANSACTIONS_UPDATE" && itemId) {
      const item = await db.get(`SELECT * FROM plaid_items WHERE item_id = ? AND is_active = 1`, itemId);
      if (item) {
        try {
          await runNamedJob("plaid_recurring_webhook", async () => {
            const recurring = await syncPlaidRecurringStreamsForItem(db, Number(item.user_id), item);
            return `item=${recurring.itemId};rec_outflow=${recurring.outflow};rec_inflow=${recurring.inflow}`;
          });
        } catch (error) {
          console.error("[plaid recurring webhook sync failed]", error);
        }
      }
    }

    res.json({ ok: true });
  })
);

app.use("/api", authMiddleware);
app.use("/api/admin", adminWriteLimiter);

app.get(
  "/api/push/config",
  asyncHandler(async (_req, res) => {
    res.json({
      enabled: PUSH_ENABLED,
      vapidPublicKey: PUSH_ENABLED ? VAPID_PUBLIC_KEY : null,
    });
  })
);

app.post(
  "/api/push/subscribe",
  asyncHandler(async (req, res) => {
    if (!PUSH_ENABLED) return res.status(503).json({ error: "Push notification is disabled" });
    const db = await getDb();
    const payload = pushSubscribeSchema.parse(req.body || {});
    const subscription = payload.subscription;
    const ts = nowIso();
    await db.run(
      `INSERT INTO push_subscriptions
        (user_id, endpoint, keys_p256dh, keys_auth, user_agent, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, endpoint) DO UPDATE SET
        keys_p256dh = excluded.keys_p256dh,
        keys_auth = excluded.keys_auth,
        user_agent = excluded.user_agent,
        updated_at = excluded.updated_at`,
      req.user.id,
      subscription.endpoint,
      subscription.keys.p256dh,
      subscription.keys.auth,
      String(req.headers["user-agent"] || "").slice(0, 300),
      ts,
      ts
    );
    res.status(201).json({ ok: true });
  })
);

app.delete(
  "/api/push/subscribe",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = pushUnsubscribeSchema.parse(req.body || {});
    await db.run(
      `DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?`,
      req.user.id,
      payload.endpoint
    );
    res.json({ ok: true });
  })
);

app.post(
  "/api/push/test",
  asyncHandler(async (req, res) => {
    if (!PUSH_ENABLED) return res.status(503).json({ error: "Push notification is disabled" });
    const db = await getDb();
    const payload = pushTestSchema.parse(req.body || {});
    const notification = {
      title: payload.title || "EndSure Reminder",
      body: payload.body || "Push test passed. Notifications are active.",
      url: payload.url || "/",
      tag: `test-${Date.now()}`,
    };
    const sent = await sendPushToUser(db, req.user.id, notification, {
      type: "push_test",
      title: notification.title,
      body: notification.body,
    });
    res.json({ ok: true, delivered: sent.delivered });
  })
);

app.get(
  "/api/passkey/register/options",
  asyncHandler(async (req, res) => {
    if (!PASSKEY_ENABLED) return res.status(503).json({ error: "Passkey is disabled" });
    const db = await getDb();
    await cleanupExpiredChallenges(db);

    const webauthnUserId = await ensureWebauthnUserId(db, req.user.id);
    const me = await db.get(`SELECT email, nickname FROM users WHERE id = ?`, req.user.id);
    const existing = await db.all(
      `SELECT credential_id, transports FROM webauthn_credentials WHERE user_id = ?`,
      req.user.id
    );
    const options = await generateRegistrationOptions({
      rpName: PASSKEY_RP_NAME,
      rpID: PASSKEY_RP_ID,
      userID: Buffer.from(webauthnUserId, "base64url"),
      userName: me?.email || req.user.email,
      userDisplayName: me?.nickname || me?.email || req.user.email,
      attestationType: "none",
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
      excludeCredentials: existing.map((x) => ({
        id: x.credential_id,
        transports: x.transports ? JSON.parse(x.transports) : undefined,
      })),
    });
    await saveChallenge(db, req.user.id, "passkey_register", options.challenge, 300);
    res.json(options);
  })
);

app.post(
  "/api/passkey/register/verify",
  asyncHandler(async (req, res) => {
    if (!PASSKEY_ENABLED) return res.status(503).json({ error: "Passkey is disabled" });
    const db = await getDb();
    const payload = passkeyRegisterVerifySchema.parse(req.body || {});
    const expectedChallenge = await consumeChallenge(db, req.user.id, "passkey_register");
    if (!expectedChallenge) return res.status(400).json({ error: "Passkey challenge expired, retry" });
    const webauthnUserId = await ensureWebauthnUserId(db, req.user.id);

    const verification = await verifyRegistrationResponse({
      response: payload.response,
      expectedChallenge,
      expectedOrigin: PASSKEY_EXPECTED_ORIGINS,
      expectedRPID: PASSKEY_RP_ID,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return res.status(400).json({ error: "Passkey registration failed" });
    }

    const credential = verification.registrationInfo.credential;
    const credentialId = credential?.id || String(payload.response?.id || "");
    if (!credentialId) return res.status(400).json({ error: "Missing credential id" });

    const transports = payload.response?.response?.transports;
    const upserted = await db.run(
      `INSERT INTO webauthn_credentials
         (user_id, webauthn_user_id, credential_id, public_key, counter, transports, device_type, backed_up, created_at, last_used_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(credential_id) DO UPDATE SET
         public_key = excluded.public_key,
         counter = excluded.counter,
         transports = excluded.transports,
         device_type = excluded.device_type,
         backed_up = excluded.backed_up,
         last_used_at = excluded.last_used_at
       WHERE webauthn_credentials.user_id = excluded.user_id`,
      req.user.id,
      webauthnUserId,
      credentialId,
      toBase64(credential.publicKey),
      Number(credential.counter || 0),
      Array.isArray(transports) ? JSON.stringify(transports) : null,
      String(verification.registrationInfo.credentialDeviceType || "singleDevice"),
      verification.registrationInfo.credentialBackedUp ? 1 : 0,
      nowIso(),
      nowIso()
    );
    if (upserted.changes === 0) {
      return res.status(409).json({ error: "Credential already belongs to another account" });
    }
    res.status(201).json({ ok: true, credentialId });
  })
);

app.get(
  "/api/passkey/credentials",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT id, credential_id, device_type, backed_up, created_at, last_used_at
       FROM webauthn_credentials
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      req.user.id
    );
    res.json(rows);
  })
);

app.delete(
  "/api/passkey/credentials/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    await db.run(`DELETE FROM webauthn_credentials WHERE id = ? AND user_id = ?`, id, req.user.id);
    res.json({ ok: true });
  })
);

app.get(
  "/api/plaid/status",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const [row, recurring, lastSync] = await Promise.all([
      db.get(`SELECT COUNT(*) AS count FROM plaid_items WHERE user_id = ? AND is_active = 1`, req.user.id),
      db.get(
        `SELECT COUNT(*) AS count
         FROM plaid_recurring_streams
         WHERE user_id = ? AND is_active = 1 AND direction = 'outflow'`,
        req.user.id
      ),
      db.get(`SELECT MAX(updated_at) AS last_sync_at FROM plaid_items WHERE user_id = ? AND is_active = 1`, req.user.id),
    ]);
    res.json({
      enabled: PLAID_ENABLED,
      refreshEnabled: PLAID_REFRESH_ENABLED,
      linkedItems: Number(row?.count || 0),
      recurringOutflowStreams: Number(recurring?.count || 0),
      lastSyncedAt: lastSync?.last_sync_at || null,
      env: PLAID_ENV,
    });
  })
);

app.post(
  "/api/plaid/link-token",
  asyncHandler(async (req, res) => {
    if (!PLAID_ENABLED || !plaidClient) return res.status(503).json({ error: "Plaid is not configured" });
    const payload = plaidLinkTokenSchema.parse(req.body || {});

    const requestPayload = {
      user: {
        client_user_id: String(req.user.id),
      },
      client_name: "EndSure",
      products: PLAID_PRODUCTS.map((x) => x),
      country_codes: PLAID_COUNTRY_CODES.map((x) => x),
      language: "en",
    };
    if (PLAID_WEBHOOK_URL) {
      requestPayload.webhook = PLAID_WEBHOOK_URL;
    }
    const response = await plaidClient.linkTokenCreate(requestPayload);
    res.json({
      linkToken: response.data.link_token,
      expiration: response.data.expiration,
      institutionName: payload.institutionName || "",
    });
  })
);

app.post(
  "/api/plaid/exchange-token",
  asyncHandler(async (req, res) => {
    if (!PLAID_ENABLED || !plaidClient) return res.status(503).json({ error: "Plaid is not configured" });
    const db = await getDb();
    const payload = plaidExchangeSchema.parse(req.body || {});
    const exchanged = await plaidClient.itemPublicTokenExchange({ public_token: payload.publicToken });
    const itemId = exchanged.data.item_id;
    const accessToken = exchanged.data.access_token;
    const ts = nowIso();

    await db.run(
      `INSERT INTO plaid_items
         (user_id, item_id, access_token, institution_name, cursor, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, 1, ?, ?)
       ON CONFLICT(item_id) DO UPDATE SET
         access_token = excluded.access_token,
         institution_name = excluded.institution_name,
         is_active = 1,
         updated_at = excluded.updated_at`,
      req.user.id,
      itemId,
      accessToken,
      payload.institutionName || null,
      ts,
      ts
    );
    try {
      const item = await db.get(`SELECT * FROM plaid_items WHERE user_id = ? AND item_id = ?`, req.user.id, itemId);
      if (item) {
        await syncPlaidItemTransactions(db, req.user.id, item);
        await syncPlaidRecurringStreamsForItem(db, req.user.id, item);
      }
    } catch (error) {
      console.error("[plaid initial sync failed]", error);
    }
    res.status(201).json({ ok: true, itemId });
  })
);

app.post(
  "/api/plaid/sync",
  asyncHandler(async (req, res) => {
    if (!PLAID_ENABLED || !plaidClient) return res.status(503).json({ error: "Plaid is not configured" });
    const db = await getDb();
    const itemId = String(req.body?.itemId || "");
    const item = await db.get(
      `SELECT * FROM plaid_items WHERE user_id = ? AND item_id = ? AND is_active = 1`,
      req.user.id,
      itemId
    );
    if (!item) return res.status(404).json({ error: "Linked item not found" });
    const result = await syncPlaidItemTransactions(db, req.user.id, item);
    const recurring = await syncPlaidRecurringStreamsForItem(db, req.user.id, item);
    res.json({ ok: true, ...result, recurring });
  })
);

app.post(
  "/api/plaid/refresh",
  asyncHandler(async (req, res) => {
    if (!PLAID_ENABLED || !plaidClient) return res.status(503).json({ error: "Plaid is not configured" });
    if (!PLAID_REFRESH_ENABLED) {
      return res.status(403).json({ error: "Plaid transactions refresh endpoint is not enabled" });
    }
    const db = await getDb();
    const itemId = String(req.body?.itemId || "").trim();
    if (itemId) {
      const item = await db.get(
        `SELECT * FROM plaid_items WHERE user_id = ? AND item_id = ? AND is_active = 1`,
        req.user.id,
        itemId
      );
      if (!item) return res.status(404).json({ error: "Linked item not found" });
      try {
        await plaidClient.transactionsRefresh({ access_token: item.access_token });
        return res.json({ ok: true, mode: "single_item", itemId });
      } catch (error) {
        const detail = String(
          error?.response?.data?.error_message || error?.message || "transactions_refresh_failed"
        ).slice(0, 300);
        return res.status(400).json({ error: "Transactions refresh failed", detail });
      }
    }

    const items = await db.all(`SELECT * FROM plaid_items WHERE user_id = ? AND is_active = 1`, req.user.id);
    if (items.length === 0) return res.status(404).json({ error: "No linked plaid items found" });
    let refreshed = 0;
    const failures = [];
    for (const item of items) {
      try {
        await plaidClient.transactionsRefresh({ access_token: item.access_token });
        refreshed += 1;
      } catch (error) {
        failures.push({
          itemId: item.item_id,
          detail: String(error?.response?.data?.error_message || error?.message || "refresh_failed").slice(0, 200),
        });
      }
    }
    res.json({
      ok: failures.length === 0,
      mode: "all_items",
      refreshed,
      failed: failures.length,
      failures,
    });
  })
);

app.get(
  "/api/plaid/recurring",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const days = Math.max(1, Math.min(60, Number(req.query.days || 30)));
    const until = dayjs().add(days, "day").format("YYYY-MM-DD");
    const rows = await db.all(
      `SELECT *
       FROM plaid_recurring_streams
       WHERE user_id = ?
         AND is_active = 1
       ORDER BY
         CASE WHEN predicted_next_date IS NULL THEN 1 ELSE 0 END,
         predicted_next_date ASC,
         updated_at DESC`,
      req.user.id
    );
    const outflowDueSoon = rows
      .filter((x) => x.direction === "outflow")
      .filter((x) => !x.predicted_next_date || x.predicted_next_date <= until);
    res.json({
      days,
      totalStreams: rows.length,
      outflowStreams: rows.filter((x) => x.direction === "outflow").length,
      inflowStreams: rows.filter((x) => x.direction === "inflow").length,
      dueSoonCount: outflowDueSoon.length,
      streams: rows,
    });
  })
);

app.post(
  "/api/plaid/recurring/refresh",
  asyncHandler(async (req, res) => {
    if (!PLAID_ENABLED || !plaidClient) return res.status(503).json({ error: "Plaid is not configured" });
    const db = await getDb();
    const itemId = String(req.body?.itemId || "");
    if (itemId) {
      const item = await db.get(
        `SELECT * FROM plaid_items WHERE user_id = ? AND item_id = ? AND is_active = 1`,
        req.user.id,
        itemId
      );
      if (!item) return res.status(404).json({ error: "Linked item not found" });
      const result = await syncPlaidRecurringStreamsForItem(db, req.user.id, item);
      return res.json({ ok: true, mode: "single_item", ...result });
    }
    const all = await syncAllPlaidRecurringStreams(db, req.user.id);
    res.json({ ok: true, mode: "all_items", ...all });
  })
);

app.get(
  "/api/risk/overdraft-forecast",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const days = Math.max(1, Math.min(30, Number(req.query.days || 7)));
    const forecast = await getOverdraftRiskForecast(db, req.user.id, days, true);
    res.json(forecast);
  })
);

app.get(
  "/api/data-sharing/consents",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT *
       FROM data_sharing_consents
       WHERE user_id = ?
       ORDER BY updated_at DESC, id DESC`,
      req.user.id
    );
    res.json(rows.map((x) => ({ ...x, scopes: x.scopes_json ? JSON.parse(x.scopes_json) : [] })));
  })
);

app.post(
  "/api/data-sharing/consents",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = dataSharingConsentSchema.parse(req.body || {});
    const ts = nowIso();
    const inserted = await db.run(
      `INSERT INTO data_sharing_consents
        (user_id, provider_name, purpose, scopes_json, status, granted_at, expires_at, revoked_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, NULL, ?, ?)`,
      req.user.id,
      payload.providerName,
      payload.purpose || "",
      JSON.stringify(payload.scopes),
      ts,
      payload.expiresAt || null,
      ts,
      ts
    );
    const row = await db.get(`SELECT * FROM data_sharing_consents WHERE id = ? AND user_id = ?`, inserted.lastID, req.user.id);
    res.status(201).json({ ...row, scopes: row.scopes_json ? JSON.parse(row.scopes_json) : [] });
  })
);

app.patch(
  "/api/data-sharing/consents/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const row = await db.get(`SELECT * FROM data_sharing_consents WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (!row) return res.status(404).json({ error: "Consent not found" });

    const updates = [];
    const values = [];
    if (req.body.providerName !== undefined) {
      const providerName = String(req.body.providerName || "").trim();
      if (!providerName || providerName.length > 120) return res.status(400).json({ error: "providerName is invalid" });
      updates.push("provider_name = ?");
      values.push(providerName);
    }
    if (req.body.purpose !== undefined) {
      const purpose = String(req.body.purpose || "");
      if (purpose.length > 200) return res.status(400).json({ error: "purpose is too long" });
      updates.push("purpose = ?");
      values.push(purpose);
    }
    if (req.body.expiresAt !== undefined) {
      const expiresAt = String(req.body.expiresAt || "");
      if (expiresAt && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
        return res.status(400).json({ error: "expiresAt format should be YYYY-MM-DD" });
      }
      updates.push("expires_at = ?");
      values.push(expiresAt || null);
    }
    if (req.body.scopes !== undefined) {
      if (!Array.isArray(req.body.scopes) || req.body.scopes.length === 0) {
        return res.status(400).json({ error: "scopes must be a non-empty string array" });
      }
      const scopes = req.body.scopes.map((x) => String(x || "").trim()).filter(Boolean);
      if (scopes.length === 0 || scopes.length > 20) return res.status(400).json({ error: "scopes is invalid" });
      updates.push("scopes_json = ?");
      values.push(JSON.stringify(scopes));
    }
    if (req.body.status !== undefined) {
      const status = String(req.body.status || "");
      if (!["active", "paused", "revoked", "expired"].includes(status)) {
        return res.status(400).json({ error: "status must be one of active|paused|revoked|expired" });
      }
      updates.push("status = ?");
      values.push(status);
      if (status === "revoked") {
        updates.push("revoked_at = ?");
        values.push(nowIso());
      }
    }
    if (updates.length === 0) return res.status(400).json({ error: "No updatable fields provided" });
    updates.push("updated_at = ?");
    values.push(nowIso(), id, req.user.id);
    await db.run(`UPDATE data_sharing_consents SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`, ...values);
    const refreshed = await db.get(`SELECT * FROM data_sharing_consents WHERE id = ? AND user_id = ?`, id, req.user.id);
    res.json({ ...refreshed, scopes: refreshed.scopes_json ? JSON.parse(refreshed.scopes_json) : [] });
  })
);

app.delete(
  "/api/data-sharing/consents/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const deleted = await db.run(`DELETE FROM data_sharing_consents WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (deleted.changes === 0) return res.status(404).json({ error: "Consent not found" });
    res.json({ ok: true });
  })
);

app.get(
  "/api/auth/me",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const user = await db.get(
      `SELECT id, email, nickname, currency, monthly_budget, accepted_ugc_terms_at, is_admin, is_suspended
       FROM users WHERE id = ?`,
      req.user.id
    );
    if (!user) return res.status(404).json({ error: "User not found" });
    user.is_admin = Number(user.is_admin || 0) === 1 || isAdminEmail(user.email) ? 1 : 0;
    return res.json(user);
  })
);

app.get(
  "/api/privacy/export",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const user = await db.get(
      `SELECT id, email, nickname, currency, monthly_budget, created_at, updated_at, accepted_ugc_terms_at
       FROM users WHERE id = ?`,
      req.user.id
    );
    if (!user) return res.status(404).json({ error: "User not found" });

    const [
      expenses,
      budgets,
      wishlist,
      subscriptions,
      splits,
      splitMembers,
      challenges,
      checkins,
      pushSubscriptions,
      passkeys,
      plaidItems,
      plaidAccounts,
      plaidTx,
      plaidRecurringStreams,
      riskSnapshots,
      dataSharingConsents,
      savingsGoals,
      priceWatchItems,
      impulseGuards,
      householdMembership,
    ] = await Promise.all([
      db.all(`SELECT * FROM expenses WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM budgets WHERE user_id = ? ORDER BY month DESC`, req.user.id),
      db.all(`SELECT * FROM wishlist WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM split_bills WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(
        `SELECT m.* FROM split_members m JOIN split_bills b ON b.id = m.split_bill_id WHERE b.user_id = ?`,
        req.user.id
      ),
      db.all(`SELECT * FROM challenges WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM challenge_checkins WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM webauthn_credentials WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM plaid_items WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM plaid_accounts WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM plaid_transactions WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM plaid_recurring_streams WHERE user_id = ? ORDER BY updated_at DESC`, req.user.id),
      db.all(`SELECT * FROM risk_snapshots WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`, req.user.id),
      db.all(`SELECT * FROM data_sharing_consents WHERE user_id = ? ORDER BY updated_at DESC`, req.user.id),
      db.all(`SELECT * FROM savings_goals WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM price_watch_items WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.all(`SELECT * FROM impulse_guards WHERE user_id = ? ORDER BY created_at DESC`, req.user.id),
      db.get(
        `SELECT hm.household_id, hm.role, h.name, h.invite_code, h.owner_user_id, h.created_at
         FROM household_members hm
         JOIN households h ON h.id = hm.household_id
         WHERE hm.user_id = ?`,
        req.user.id
      ),
    ]);

    res.json({
      exportedAt: nowIso(),
      user,
      data: {
        expenses,
        budgets,
        wishlist,
        subscriptions,
        splits,
        splitMembers,
        challenges,
        checkins,
        pushSubscriptions,
        passkeys,
        plaidItems,
        plaidAccounts,
        plaidTransactions: plaidTx,
        plaidRecurringStreams,
        riskSnapshots,
        dataSharingConsents: dataSharingConsents.map((x) => ({
          ...x,
          scopes: x.scopes_json ? JSON.parse(x.scopes_json) : [],
        })),
        savingsGoals: savingsGoals.map(toSavingsGoalView),
        priceWatchItems,
        impulseGuards: impulseGuards.map((x) => ({
          ...x,
          can_decide: x.decision === "pending" && x.cooling_until ? dayjs(x.cooling_until).isBefore(dayjs()) : false,
        })),
        household: householdMembership || null,
      },
    });
  })
);

app.delete(
  "/api/account",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = deleteAccountSchema.parse(req.body || {});
    if (payload.confirmText !== "DELETE") {
      return res.status(400).json({ error: "confirmText must be DELETE" });
    }
    const user = await db.get(`SELECT id, email, password_hash FROM users WHERE id = ?`, req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    if (user.password_hash) {
      if (!payload.password) return res.status(400).json({ error: "Password required for account deletion" });
      const ok = await bcrypt.compare(payload.password, user.password_hash);
      if (!ok) return res.status(403).json({ error: "Invalid password" });
    }

    await db.exec("BEGIN");
    try {
      const ownedHouseholds = await db.all(`SELECT id FROM households WHERE owner_user_id = ?`, req.user.id);
      for (const household of ownedHouseholds) {
        const successor = await db.get(
          `SELECT user_id
           FROM household_members
           WHERE household_id = ? AND user_id <> ?
           ORDER BY created_at ASC
           LIMIT 1`,
          household.id,
          req.user.id
        );
        if (successor) {
          await db.run(
            `UPDATE households
             SET owner_user_id = ?, updated_at = ?
             WHERE id = ?`,
            successor.user_id,
            nowIso(),
            household.id
          );
          await db.run(
            `UPDATE household_members
             SET role = 'owner'
             WHERE household_id = ? AND user_id = ?`,
            household.id,
            successor.user_id
          );
        } else {
          await db.run(`DELETE FROM households WHERE id = ?`, household.id);
        }
      }
      await db.run(`DELETE FROM household_members WHERE user_id = ?`, req.user.id);

      await db.run(`DELETE FROM challenge_checkins WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM expenses WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM budgets WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM wishlist WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM subscriptions WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM split_bills WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM challenges WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM community_post_likes WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM community_comments WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM community_reports WHERE reporter_user_id = ? OR target_user_id = ?`, req.user.id, req.user.id);
      await db.run(`DELETE FROM user_blocks WHERE user_id = ? OR blocked_user_id = ?`, req.user.id, req.user.id);
      await db.run(`DELETE FROM community_moderation_actions WHERE admin_user_id = ?`, req.user.id);
      await db.run(`DELETE FROM community_posts WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM push_subscriptions WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM webauthn_credentials WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM webauthn_challenges WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM auth_events WHERE user_id = ? OR email = ?`, req.user.id, user.email);
      await db.run(`DELETE FROM plaid_transactions WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM plaid_accounts WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM plaid_items WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM plaid_recurring_streams WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM risk_snapshots WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM data_sharing_consents WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM savings_goals WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM price_watch_items WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM impulse_guards WHERE user_id = ?`, req.user.id);
      await db.run(`DELETE FROM users WHERE id = ?`, req.user.id);
      await db.exec("COMMIT");
    } catch (error) {
      await db.exec("ROLLBACK");
      throw error;
    }

    await logAuthEvent(db, req, {
      email: user.email,
      type: "account_delete",
      result: "success",
      details: "user_deleted_self",
    });
    res.json({ ok: true });
  })
);

app.get(
  "/api/bootstrap",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const month = String(req.query.month || monthKey());
    const userId = req.user.id;
    const [summary, categories, reminders, challenges, challengeReminders] = await Promise.all([
      getBudgetSnapshot(db, userId, month),
      db.all(`SELECT * FROM categories ORDER BY id ASC`),
      getSubscriptionReminders(db, userId, 3),
      getEvaluatedChallenges(db, userId),
      getTodayChallengeReminders(db, userId),
    ]);

    res.json({
      userId,
      userEmail: req.user.email,
      summary,
      categories,
      reminders,
      challenges: challenges.slice(0, 5),
      challengeReminders,
    });
  })
);

app.get(
  "/api/categories",
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    res.json(await db.all(`SELECT * FROM categories ORDER BY id ASC`));
  })
);

app.get(
  "/api/budget",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const month = String(req.query.month || monthKey());
    res.json(await getBudgetSnapshot(db, req.user.id, month));
  })
);

app.post(
  "/api/budget",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = budgetSchema.parse(req.body);
    const month = payload.month || monthKey();
    const userId = req.user.id;

    await db.run(
      `INSERT INTO budgets (
         user_id, month, total_budget, food_budget, shopping_budget, entertainment_budget, transport_budget, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, month) DO UPDATE SET
         total_budget = excluded.total_budget,
         food_budget = excluded.food_budget,
         shopping_budget = excluded.shopping_budget,
         entertainment_budget = excluded.entertainment_budget,
         transport_budget = excluded.transport_budget`,
      userId,
      month,
      payload.totalBudget,
      payload.foodBudget ?? null,
      payload.shoppingBudget ?? null,
      payload.entertainmentBudget ?? null,
      payload.transportBudget ?? null,
      nowIso()
    );

    await db.run(`UPDATE users SET monthly_budget = ?, updated_at = ? WHERE id = ?`, payload.totalBudget, nowIso(), userId);
    res.json(await getBudgetSnapshot(db, userId, month));
  })
);

app.post(
  "/api/expenses",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = expenseSchema.parse(req.body);
    try {
      const row = await createExpenseRecord(db, req.user.id, payload);
      res.status(201).json(row);
    } catch (error) {
      if (error.message === "Invalid categoryId") {
        return res.status(400).json({ error: "Invalid categoryId" });
      }
      throw error;
    }
  })
);

app.get(
  "/api/expenses",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const month = String(req.query.month || monthKey());
    const limit = Math.min(500, Number(req.query.limit || 100));
    const { startDate, endDate } = monthRange(month);
    const rows = await db.all(
      `SELECT e.*, c.name AS category_name
       FROM expenses e
       LEFT JOIN categories c ON c.id = e.category_id
       WHERE e.user_id = ? AND e.expense_date BETWEEN ? AND ?
       ORDER BY e.expense_date DESC, e.id DESC
       LIMIT ?`,
      req.user.id,
      startDate,
      endDate,
      limit
    );
    res.json(rows);
  })
);

app.post(
  "/api/voice/parse",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = voiceParseSchema.parse(req.body);
    const parsed = parseExpenseText(payload.text);
    const categoryId = await ensureCategoryIdByName(db, parsed.categoryName);
    const suggestion = { ...parsed, categoryId };

    if (!payload.save) return res.json({ parsed: suggestion });
    if (!suggestion.amount || !categoryId) {
      return res.status(400).json({ error: "Unable to auto save from voice text", parsed: suggestion });
    }
    const saved = await createExpenseRecord(db, req.user.id, {
      amount: suggestion.amount,
      categoryId,
      note: `VOICE: ${parsed.rawText}`.slice(0, 120),
      paymentMethod: "voice",
      expenseDate: suggestion.expenseDate,
    });
    return res.status(201).json({ parsed: suggestion, saved });
  })
);

app.post(
  "/api/ocr/expense",
  ocrLimiter,
  upload.single("image"),
  asyncHandler(async (req, res) => {
    const db = await getDb();
    if (!req.file) return res.status(400).json({ error: "No image uploaded" });

    try {
      const validSignature = await validateImageSignature(req.file.path);
      if (!validSignature) {
        return res.status(400).json({ error: "Invalid image file signature" });
      }

      const ocrMode = String(req.body.ocrMode || "zh_en");
      const rawText = await recognizeImageText(req.file.path, ocrMode);
      const parsed = parseExpenseText(rawText);
      const categoryId = await ensureCategoryIdByName(db, parsed.categoryName);
      const result = {
        ...parsed,
        categoryId,
        previewText: parsed.rawText.slice(0, 220),
        ocrMode,
      };

      const save = String(req.body.save || "false") === "true";
      if (!save) return res.json({ parsed: result });
      if (!result.amount || !result.categoryId) {
        return res.status(400).json({ error: "Unable to auto save from OCR", parsed: result });
      }

      const saved = await createExpenseRecord(db, req.user.id, {
        amount: result.amount,
        categoryId: result.categoryId,
        note: `OCR: ${parsed.rawText}`.slice(0, 120),
        paymentMethod: "ocr",
        expenseDate: result.expenseDate,
      });
      return res.status(201).json({ parsed: result, saved });
    } finally {
      await fsp.unlink(req.file.path).catch(() => {});
    }
  })
);

app.get(
  "/api/summary",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const month = String(req.query.month || monthKey());
    const userId = req.user.id;
    const [summary, categoryTotals, reminders, challenges, challengeReminders, risk] = await Promise.all([
      getBudgetSnapshot(db, userId, month),
      getCategoryTotals(db, userId, month),
      getSubscriptionReminders(db, userId, 3),
      getEvaluatedChallenges(db, userId),
      getTodayChallengeReminders(db, userId),
      getOverdraftRiskForecast(db, userId, 7, false).catch(() => null),
    ]);
    const riskAlerts = [];
    if (risk && risk.level !== "low") {
      riskAlerts.push({
        level: risk.level,
        message:
          risk.level === "high"
            ? `预计 ${risk.days} 天后资金缺口 ${clampCurrency(Math.abs(risk.projectedRemaining))} 元，请立即收缩支出。`
            : `预计 ${risk.days} 天后资金紧张，剩余 ${clampCurrency(risk.projectedRemaining)} 元。`,
      });
    }
    res.json({
      ...summary,
      categoryTotals,
      reminders,
      challenges,
      challengeReminders,
      riskForecast: risk,
      riskAlerts,
    });
  })
);

app.get(
  "/api/dashboard",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const month = String(req.query.month || monthKey());
    const userId = req.user.id;

    const [summary, categoryTotals, reminders, challenges, challengeReminders, riskForecast] = await Promise.all([
      getBudgetSnapshot(db, userId, month),
      getCategoryTotals(db, userId, month),
      getSubscriptionReminders(db, userId, 3),
      getEvaluatedChallenges(db, userId),
      getTodayChallengeReminders(db, userId),
      getOverdraftRiskForecast(db, userId, 7, false).catch(() => null),
    ]);

    const [
      categories,
      expenses,
      wishlist,
      subscriptions,
      splits,
      passkeys,
      plaidItemCount,
      recurringOutflowCount,
      recurringDueSoon,
      dataSharingConsents,
      savingsGoals,
      priceWatchItems,
      impulseGuards,
      household,
    ] = await Promise.all([
      db.all(`SELECT * FROM categories ORDER BY id ASC`),
      (async () => {
        const { startDate, endDate } = monthRange(month);
        return db.all(
          `SELECT e.*, c.name AS category_name
           FROM expenses e
           LEFT JOIN categories c ON c.id = e.category_id
           WHERE e.user_id = ? AND e.expense_date BETWEEN ? AND ?
           ORDER BY e.expense_date DESC, e.id DESC
           LIMIT 500`,
          userId,
          startDate,
          endDate
        );
      })(),
      db.all(
        `SELECT *,
           CASE WHEN status='cooling' AND cooldown_until <= ? THEN 1 ELSE 0 END AS can_decide
         FROM wishlist
         WHERE user_id = ?
         ORDER BY created_at DESC`,
        nowIso(),
        userId
      ),
      db.all(
        `SELECT * FROM subscriptions
         WHERE user_id = ?
         ORDER BY is_active DESC, billing_day ASC, id DESC`,
        userId
      ),
      getSplitBillsWithMembers(db, userId, 50),
      db.all(
        `SELECT id, credential_id, device_type, backed_up, created_at, last_used_at
         FROM webauthn_credentials
         WHERE user_id = ?
         ORDER BY created_at DESC`,
        userId
      ),
      db.get(`SELECT COUNT(*) AS count FROM plaid_items WHERE user_id = ? AND is_active = 1`, userId),
      db.get(
        `SELECT COUNT(*) AS count
         FROM plaid_recurring_streams
         WHERE user_id = ? AND is_active = 1 AND direction = 'outflow'`,
        userId
      ),
      db.all(
        `SELECT stream_id, merchant_name, description, predicted_next_date, last_amount, frequency
         FROM plaid_recurring_streams
         WHERE user_id = ?
           AND is_active = 1
           AND direction = 'outflow'
           AND predicted_next_date IS NOT NULL
           AND predicted_next_date <= ?
         ORDER BY predicted_next_date ASC
         LIMIT 20`,
        userId,
        dayjs().add(30, "day").format("YYYY-MM-DD")
      ),
      db.all(
        `SELECT id, provider_name, purpose, scopes_json, status, granted_at, expires_at, revoked_at, updated_at
         FROM data_sharing_consents
         WHERE user_id = ?
         ORDER BY updated_at DESC`,
        userId
      ),
      db.all(
        `SELECT *
         FROM savings_goals
         WHERE user_id = ?
         ORDER BY status = 'active' DESC, updated_at DESC`,
        userId
      ),
      db.all(
        `SELECT *
         FROM price_watch_items
         WHERE user_id = ?
         ORDER BY status = 'watching' DESC, updated_at DESC`,
        userId
      ),
      db.all(
        `SELECT *,
           CASE WHEN decision = 'pending' AND cooling_until <= ? THEN 1 ELSE 0 END AS can_decide
         FROM impulse_guards
         WHERE user_id = ?
         ORDER BY created_at DESC`,
        nowIso(),
        userId
      ),
      getHouseholdContext(db, userId, month),
    ]);

    res.json({
      month,
      summary: {
        ...summary,
        categoryTotals,
        reminders,
        challenges,
        challengeReminders,
        riskForecast,
        riskAlerts:
          riskForecast && riskForecast.level !== "low"
            ? [
                {
                  level: riskForecast.level,
                  message:
                    riskForecast.level === "high"
                      ? `预计 7 天后资金缺口 ${clampCurrency(Math.abs(riskForecast.projectedRemaining))} 元。`
                      : `预计 7 天后资金紧张，剩余 ${clampCurrency(riskForecast.projectedRemaining)} 元。`,
                },
              ]
            : [],
      },
      categories,
      expenses,
      wishlist,
      subscriptions,
      splits,
      recurringDueSoon,
      riskForecast,
      dataSharingConsents: dataSharingConsents.map((x) => ({
        ...x,
        scopes: x.scopes_json ? JSON.parse(x.scopes_json) : [],
      })),
      savingsGoals: savingsGoals.map(toSavingsGoalView),
      priceWatchItems,
      impulseGuards,
      household,
      challenges,
      challengeReminders,
      pushConfig: {
        enabled: PUSH_ENABLED,
        vapidPublicKey: PUSH_ENABLED ? VAPID_PUBLIC_KEY : null,
      },
      passkeys,
      plaidStatus: {
        enabled: PLAID_ENABLED,
        linkedItems: Number(plaidItemCount?.count || 0),
        recurringOutflowStreams: Number(recurringOutflowCount?.count || 0),
        env: PLAID_ENV,
      },
    });
  })
);

app.post(
  "/api/ai/advice",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const scenario = String(req.body.scenario || "general");
    const month = String(req.body.month || monthKey());
    const userId = req.user.id;
    const summary = await getBudgetSnapshot(db, userId, month);
    const [categories, subscriptions] = await Promise.all([
      getCategoryTotals(db, userId, month),
      db.all(`SELECT * FROM subscriptions WHERE user_id = ? AND is_active = 1`, userId),
    ]);

    const context = {
      ...req.body.data,
      budgetRemaining: summary.monthRemaining,
      daysLeft: summary.daysLeft,
      currentDailyAllowance: summary.todayRecommendedLimit,
      topCategories: categories.slice(0, 5).map((x) => ({ name: x.name, total: Number(x.total) })),
      subscriptions,
    };
    const ruleAdvice = generateAdvice({ scenario, context });
    let llmAdvice = null;
    try {
      const aiConfig = await getResolvedAiConfig(db);
      llmAdvice = await generateAdviceWithLlm(aiConfig, scenario, context);
    } catch (error) {
      console.error("[ai advice] llm fallback to rules", error);
    }
    res.json({
      ...(llmAdvice || ruleAdvice),
      source: llmAdvice ? "llm" : "rules",
    });
  })
);

app.post(
  "/api/wishlist",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = wishlistSchema.parse(req.body);
    const createdAt = nowIso();
    const cooldownUntil = dayjs().add(payload.cooldownHours, "hour").toISOString();

    const inserted = await db.run(
      `INSERT INTO wishlist (
         user_id, item_name, price, is_need, reason, expected_frequency, cooldown_until, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 'cooling', ?, ?)`,
      req.user.id,
      payload.itemName,
      payload.price,
      payload.isNeed ? 1 : 0,
      payload.reason,
      payload.expectedFrequency,
      cooldownUntil,
      createdAt,
      createdAt
    );
    res.status(201).json(await db.get(`SELECT * FROM wishlist WHERE id = ?`, inserted.lastID));
  })
);

app.get(
  "/api/wishlist",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT *,
         CASE WHEN status='cooling' AND cooldown_until <= ? THEN 1 ELSE 0 END AS can_decide
       FROM wishlist
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      nowIso(),
      req.user.id
    );
    res.json(rows);
  })
);

app.patch(
  "/api/wishlist/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const status = req.body.status;
    if (!["cooling", "bought", "skipped"].includes(status)) {
      return res.status(400).json({ error: "status must be one of cooling|bought|skipped" });
    }
    const current = await db.get(`SELECT * FROM wishlist WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (!current) return res.status(404).json({ error: "Wishlist item not found" });
    if (current.status === "cooling" && status !== "cooling" && dayjs(current.cooldown_until).isAfter(dayjs())) {
      return res.status(400).json({ error: "Still in cooldown period" });
    }
    await db.run(
      `UPDATE wishlist
       SET status = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      status,
      nowIso(),
      id,
      req.user.id
    );
    res.json(await db.get(`SELECT * FROM wishlist WHERE id = ?`, id));
  })
);

app.post(
  "/api/subscriptions",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = subscriptionSchema.parse(req.body);
    const ts = nowIso();
    const inserted = await db.run(
      `INSERT INTO subscriptions (
         user_id, name, amount, cycle, billing_day, last_used_at, is_active, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      req.user.id,
      payload.name,
      payload.amount,
      payload.cycle,
      payload.billingDay,
      payload.lastUsedAt || null,
      ts,
      ts
    );
    res.status(201).json(await db.get(`SELECT * FROM subscriptions WHERE id = ?`, inserted.lastID));
  })
);

app.get(
  "/api/subscriptions",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT * FROM subscriptions
       WHERE user_id = ?
       ORDER BY is_active DESC, billing_day ASC, id DESC`,
      req.user.id
    );
    res.json(rows);
  })
);

app.get(
  "/api/subscriptions/reminders",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const days = Number(req.query.days || 3);
    res.json(await getSubscriptionReminders(db, req.user.id, days));
  })
);

app.patch(
  "/api/subscriptions/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const allowed = ["name", "amount", "cycle", "billing_day", "last_used_at", "is_active"];
    const updates = [];
    const values = [];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates.push(`${key} = ?`);
        values.push(req.body[key]);
      }
    }
    if (updates.length === 0) {
      return res.status(400).json({ error: "No updatable fields provided" });
    }
    updates.push("updated_at = ?");
    values.push(nowIso(), id, req.user.id);
    const updated = await db.run(`UPDATE subscriptions SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`, ...values);
    if (updated.changes === 0) {
      return res.status(404).json({ error: "Subscription not found" });
    }
    res.json(await db.get(`SELECT * FROM subscriptions WHERE id = ? AND user_id = ?`, id, req.user.id));
  })
);

app.post(
  "/api/splits",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = splitSchema.parse(req.body);
    const createdAt = nowIso();

    const insertBill = await db.run(
      `INSERT INTO split_bills (user_id, title, total_amount, split_mode, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      req.user.id,
      payload.title,
      payload.totalAmount,
      payload.splitMode,
      createdAt
    );

    const billId = insertBill.lastID;
    let members = payload.members;
    if (payload.splitMode === "equal") {
      const each = clampCurrency(payload.totalAmount / payload.members.length);
      members = payload.members.map((m, index) => {
        if (index === payload.members.length - 1) {
          const assigned = clampCurrency(each * (payload.members.length - 1));
          return { ...m, amount: clampCurrency(payload.totalAmount - assigned) };
        }
        return { ...m, amount: each };
      });
    }

    for (const m of members) {
      await db.run(
        `INSERT INTO split_members (split_bill_id, member_name, amount, paid_amount, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        billId,
        m.name,
        m.amount ?? 0,
        m.paidAmount ?? 0,
        createdAt
      );
    }

    const result = await db.get(`SELECT * FROM split_bills WHERE id = ?`, billId);
    const memberRows = await db.all(`SELECT * FROM split_members WHERE split_bill_id = ?`, billId);
    res.status(201).json({
      ...result,
      members: memberRows.map((m) => ({ ...m, owe_amount: clampCurrency(m.amount - m.paid_amount) })),
    });
  })
);

app.get(
  "/api/splits",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    res.json(await getSplitBillsWithMembers(db, req.user.id, 50));
  })
);

app.post(
  "/api/challenges",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = challengeSchema.parse(req.body);
    const startDate = payload.startDate || dayjs().format("YYYY-MM-DD");
    const endDate = payload.endDate || dayjs(startDate).add(6, "day").format("YYYY-MM-DD");
    if (dayjs(endDate).isBefore(dayjs(startDate))) {
      return res.status(400).json({ error: "endDate must be after startDate" });
    }

    const createdAt = nowIso();
    const inserted = await db.run(
      `INSERT INTO challenges (
         user_id, type, title, target_value, start_date, end_date, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      req.user.id,
      payload.type,
      payload.title,
      payload.targetValue,
      startDate,
      endDate,
      createdAt,
      createdAt
    );

    const challenge = await db.get(`SELECT * FROM challenges WHERE id = ?`, inserted.lastID);
    res.status(201).json(await evaluateChallenge(db, challenge, req.user.id));
  })
);

app.post(
  "/api/challenges/templates",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const now = dayjs();
    const monthStart = now.startOf("month").format("YYYY-MM-DD");
    const monthEnd = now.endOf("month").format("YYYY-MM-DD");
    const weekEnd = now.add(6, "day").format("YYYY-MM-DD");
    const createdAt = nowIso();
    const templates = [
      {
        type: "no_takeout_days",
        title: "7 天不点外卖",
        target: 7,
        start: now.format("YYYY-MM-DD"),
        end: weekEnd,
      },
      {
        type: "milk_tea_budget",
        title: "本月奶茶预算控制",
        target: 120,
        start: monthStart,
        end: monthEnd,
      },
      {
        type: "no_impulse_buy",
        title: "本周不冲动购物",
        target: 1,
        start: now.format("YYYY-MM-DD"),
        end: weekEnd,
      },
    ];

    for (const tpl of templates) {
      const existed = await db.get(
        `SELECT id FROM challenges
         WHERE user_id = ? AND type = ? AND title = ? AND start_date = ? AND end_date = ?`,
        req.user.id,
        tpl.type,
        tpl.title,
        tpl.start,
        tpl.end
      );
      if (!existed) {
        await db.run(
          `INSERT INTO challenges (
             user_id, type, title, target_value, start_date, end_date, status, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
          req.user.id,
          tpl.type,
          tpl.title,
          tpl.target,
          tpl.start,
          tpl.end,
          createdAt,
          createdAt
        );
      }
    }
    res.json(await getEvaluatedChallenges(db, req.user.id));
  })
);

app.get(
  "/api/challenges",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    res.json(await getEvaluatedChallenges(db, req.user.id));
  })
);

app.get(
  "/api/challenges/reminders/today",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    res.json(await getTodayChallengeReminders(db, req.user.id));
  })
);

app.post(
  "/api/challenges/:id/checkin",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const challengeId = Number(req.params.id);
    const payload = challengeCheckinSchema.parse(req.body || {});
    const checkinDate = payload.checkinDate || dayjs().format("YYYY-MM-DD");

    const challenge = await db.get(
      `SELECT * FROM challenges WHERE id = ? AND user_id = ?`,
      challengeId,
      req.user.id
    );
    if (!challenge) return res.status(404).json({ error: "Challenge not found" });
    if (challenge.status !== "active") return res.status(400).json({ error: "Only active challenges can be checked in" });
    if (dayjs(checkinDate).isBefore(dayjs(challenge.start_date)) || dayjs(checkinDate).isAfter(dayjs(challenge.end_date))) {
      return res.status(400).json({ error: "checkinDate is out of challenge range" });
    }

    await db.run(
      `INSERT INTO challenge_checkins (challenge_id, user_id, checkin_date, note, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(challenge_id, checkin_date) DO UPDATE SET note = excluded.note`,
      challengeId,
      req.user.id,
      checkinDate,
      payload.note,
      nowIso()
    );

    const refreshed = await db.get(`SELECT * FROM challenges WHERE id = ?`, challengeId);
    res.json(await evaluateChallenge(db, refreshed, req.user.id));
  })
);

app.get(
  "/api/challenges/:id/checkins",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const challengeId = Number(req.params.id);
    const challenge = await db.get(
      `SELECT id FROM challenges WHERE id = ? AND user_id = ?`,
      challengeId,
      req.user.id
    );
    if (!challenge) return res.status(404).json({ error: "Challenge not found" });
    const rows = await db.all(
      `SELECT id, checkin_date, note, created_at
       FROM challenge_checkins
       WHERE challenge_id = ? AND user_id = ?
       ORDER BY checkin_date DESC`,
      challengeId,
      req.user.id
    );
    res.json(rows);
  })
);

app.patch(
  "/api/challenges/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const status = req.body.status;
    if (!["active", "completed", "failed", "archived"].includes(status)) {
      return res.status(400).json({ error: "status must be one of active|completed|failed|archived" });
    }
    await db.run(
      `UPDATE challenges
       SET status = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      status,
      nowIso(),
      id,
      req.user.id
    );
    const row = await db.get(`SELECT * FROM challenges WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (!row) return res.status(404).json({ error: "Challenge not found" });
    res.json(await evaluateChallenge(db, row, req.user.id));
  })
);

app.get(
  "/api/savings-goals",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT *
       FROM savings_goals
       WHERE user_id = ?
       ORDER BY status = 'active' DESC, updated_at DESC`,
      req.user.id
    );
    res.json(rows.map(toSavingsGoalView));
  })
);

app.post(
  "/api/savings-goals",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = savingsGoalSchema.parse(req.body || {});
    const ts = nowIso();
    const inserted = await db.run(
      `INSERT INTO savings_goals
        (user_id, name, target_amount, current_amount, target_date, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
      req.user.id,
      payload.name,
      payload.targetAmount,
      payload.currentAmount,
      payload.targetDate || null,
      ts,
      ts
    );
    const row = await db.get(`SELECT * FROM savings_goals WHERE id = ? AND user_id = ?`, inserted.lastID, req.user.id);
    res.status(201).json(toSavingsGoalView(row));
  })
);

app.patch(
  "/api/savings-goals/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const current = await db.get(`SELECT * FROM savings_goals WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (!current) return res.status(404).json({ error: "Savings goal not found" });

    const updates = [];
    const values = [];
    if (req.body.name !== undefined) {
      const name = String(req.body.name || "").trim();
      if (!name || name.length > 80) return res.status(400).json({ error: "name is invalid" });
      updates.push("name = ?");
      values.push(name);
    }
    if (req.body.targetAmount !== undefined) {
      const targetAmount = Number(req.body.targetAmount);
      if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
        return res.status(400).json({ error: "targetAmount must be positive" });
      }
      updates.push("target_amount = ?");
      values.push(targetAmount);
    }
    if (req.body.currentAmount !== undefined) {
      const currentAmount = Number(req.body.currentAmount);
      if (!Number.isFinite(currentAmount) || currentAmount < 0) {
        return res.status(400).json({ error: "currentAmount must be non-negative" });
      }
      updates.push("current_amount = ?");
      values.push(currentAmount);
    }
    if (req.body.increment !== undefined) {
      const increment = Number(req.body.increment);
      if (!Number.isFinite(increment)) return res.status(400).json({ error: "increment must be a number" });
      updates.push("current_amount = MAX(0, current_amount + ?)");
      values.push(increment);
    }
    if (req.body.targetDate !== undefined) {
      const targetDate = String(req.body.targetDate || "").trim();
      if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
        return res.status(400).json({ error: "targetDate format should be YYYY-MM-DD" });
      }
      updates.push("target_date = ?");
      values.push(targetDate || null);
    }
    if (req.body.status !== undefined) {
      const status = String(req.body.status || "");
      if (!["active", "completed", "paused", "cancelled"].includes(status)) {
        return res.status(400).json({ error: "status must be one of active|completed|paused|cancelled" });
      }
      updates.push("status = ?");
      values.push(status);
    }
    if (updates.length === 0) return res.status(400).json({ error: "No updatable fields provided" });

    updates.push("updated_at = ?");
    values.push(nowIso(), id, req.user.id);
    await db.run(`UPDATE savings_goals SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`, ...values);
    const row = await db.get(`SELECT * FROM savings_goals WHERE id = ? AND user_id = ?`, id, req.user.id);
    res.json(toSavingsGoalView(row));
  })
);

app.delete(
  "/api/savings-goals/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const result = await db.run(`DELETE FROM savings_goals WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (result.changes === 0) return res.status(404).json({ error: "Savings goal not found" });
    res.json({ ok: true });
  })
);

app.get(
  "/api/price-watch",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT *
       FROM price_watch_items
       WHERE user_id = ?
       ORDER BY status = 'watching' DESC, updated_at DESC`,
      req.user.id
    );
    res.json(rows);
  })
);

app.post(
  "/api/price-watch",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = priceWatchSchema.parse(req.body || {});
    const ts = nowIso();
    const status =
      payload.currentPrice !== undefined && Number(payload.currentPrice) <= Number(payload.targetPrice)
        ? "hit_target"
        : "watching";
    const inserted = await db.run(
      `INSERT INTO price_watch_items
        (user_id, item_name, source, target_price, current_price, last_checked_at, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      req.user.id,
      payload.itemName,
      payload.source || null,
      payload.targetPrice,
      payload.currentPrice ?? null,
      payload.currentPrice !== undefined ? ts : null,
      status,
      ts,
      ts
    );
    res.status(201).json(await db.get(`SELECT * FROM price_watch_items WHERE id = ? AND user_id = ?`, inserted.lastID, req.user.id));
  })
);

app.patch(
  "/api/price-watch/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const current = await db.get(`SELECT * FROM price_watch_items WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (!current) return res.status(404).json({ error: "Price watch item not found" });

    const updates = [];
    const values = [];
    if (req.body.itemName !== undefined) {
      const itemName = String(req.body.itemName || "").trim();
      if (!itemName || itemName.length > 120) return res.status(400).json({ error: "itemName is invalid" });
      updates.push("item_name = ?");
      values.push(itemName);
    }
    if (req.body.source !== undefined) {
      const source = String(req.body.source || "").trim();
      if (source.length > 120) return res.status(400).json({ error: "source is too long" });
      updates.push("source = ?");
      values.push(source || null);
    }
    if (req.body.targetPrice !== undefined) {
      const targetPrice = Number(req.body.targetPrice);
      if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
        return res.status(400).json({ error: "targetPrice must be positive" });
      }
      updates.push("target_price = ?");
      values.push(targetPrice);
    }
    if (req.body.currentPrice !== undefined) {
      const currentPrice = Number(req.body.currentPrice);
      if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
        return res.status(400).json({ error: "currentPrice must be positive" });
      }
      updates.push("current_price = ?");
      values.push(currentPrice);
      updates.push("last_checked_at = ?");
      values.push(nowIso());
    }
    if (req.body.status !== undefined) {
      const status = String(req.body.status || "");
      if (!["watching", "hit_target", "archived"].includes(status)) {
        return res.status(400).json({ error: "status must be one of watching|hit_target|archived" });
      }
      updates.push("status = ?");
      values.push(status);
    }
    if (updates.length === 0) return res.status(400).json({ error: "No updatable fields provided" });

    updates.push("updated_at = ?");
    values.push(nowIso(), id, req.user.id);
    await db.run(`UPDATE price_watch_items SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`, ...values);

    const refreshed = await db.get(`SELECT * FROM price_watch_items WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (Number(refreshed.current_price || 0) > 0 && Number(refreshed.target_price || 0) > 0) {
      const autoStatus = Number(refreshed.current_price) <= Number(refreshed.target_price) ? "hit_target" : refreshed.status;
      if (autoStatus !== refreshed.status) {
        await db.run(`UPDATE price_watch_items SET status = ?, updated_at = ? WHERE id = ?`, autoStatus, nowIso(), id);
      }
    }

    res.json(await db.get(`SELECT * FROM price_watch_items WHERE id = ? AND user_id = ?`, id, req.user.id));
  })
);

app.delete(
  "/api/price-watch/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const result = await db.run(`DELETE FROM price_watch_items WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (result.changes === 0) return res.status(404).json({ error: "Price watch item not found" });
    res.json({ ok: true });
  })
);

app.get(
  "/api/impulse-guards",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT *,
         CASE WHEN decision = 'pending' AND cooling_until <= ? THEN 1 ELSE 0 END AS can_decide
       FROM impulse_guards
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      nowIso(),
      req.user.id
    );
    res.json(rows);
  })
);

app.post(
  "/api/impulse-guards",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = impulseGuardSchema.parse(req.body || {});
    const ts = nowIso();
    const coolingUntil = dayjs().add(payload.coolingHours, "hour").toISOString();
    const inserted = await db.run(
      `INSERT INTO impulse_guards
        (user_id, item_name, price, threshold, decision, cooling_until, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      req.user.id,
      payload.itemName,
      payload.price,
      payload.threshold,
      coolingUntil,
      payload.note,
      ts,
      ts
    );
    res.status(201).json(await db.get(`SELECT * FROM impulse_guards WHERE id = ? AND user_id = ?`, inserted.lastID, req.user.id));
  })
);

app.patch(
  "/api/impulse-guards/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const current = await db.get(`SELECT * FROM impulse_guards WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (!current) return res.status(404).json({ error: "Impulse guard item not found" });

    const updates = [];
    const values = [];
    if (req.body.itemName !== undefined) {
      const itemName = String(req.body.itemName || "").trim();
      if (!itemName || itemName.length > 120) return res.status(400).json({ error: "itemName is invalid" });
      updates.push("item_name = ?");
      values.push(itemName);
    }
    if (req.body.price !== undefined) {
      const price = Number(req.body.price);
      if (!Number.isFinite(price) || price <= 0) return res.status(400).json({ error: "price must be positive" });
      updates.push("price = ?");
      values.push(price);
    }
    if (req.body.threshold !== undefined) {
      const threshold = Number(req.body.threshold);
      if (!Number.isFinite(threshold) || threshold <= 0) return res.status(400).json({ error: "threshold must be positive" });
      updates.push("threshold = ?");
      values.push(threshold);
    }
    if (req.body.note !== undefined) {
      const note = String(req.body.note || "");
      if (note.length > 200) return res.status(400).json({ error: "note is too long" });
      updates.push("note = ?");
      values.push(note);
    }
    if (req.body.coolingHours !== undefined) {
      const coolingHours = Number(req.body.coolingHours);
      if (!Number.isInteger(coolingHours) || coolingHours < 1 || coolingHours > 720) {
        return res.status(400).json({ error: "coolingHours must be an integer between 1 and 720" });
      }
      updates.push("cooling_until = ?");
      values.push(dayjs().add(coolingHours, "hour").toISOString());
      updates.push("decision = 'pending'");
    }
    if (req.body.decision !== undefined) {
      const decision = String(req.body.decision || "");
      if (!["pending", "bought", "skipped"].includes(decision)) {
        return res.status(400).json({ error: "decision must be one of pending|bought|skipped" });
      }
      const canDecide = current.decision !== "pending" || dayjs(current.cooling_until).isBefore(dayjs());
      if (decision !== "pending" && !canDecide) {
        return res.status(400).json({ error: "Cooling period not finished yet" });
      }
      updates.push("decision = ?");
      values.push(decision);
    }
    if (updates.length === 0) return res.status(400).json({ error: "No updatable fields provided" });

    updates.push("updated_at = ?");
    values.push(nowIso(), id, req.user.id);
    await db.run(`UPDATE impulse_guards SET ${updates.join(", ")} WHERE id = ? AND user_id = ?`, ...values);
    const row = await db.get(`SELECT * FROM impulse_guards WHERE id = ? AND user_id = ?`, id, req.user.id);
    res.json({
      ...row,
      can_decide: row.decision === "pending" && row.cooling_until ? dayjs(row.cooling_until).isBefore(dayjs()) : false,
    });
  })
);

app.delete(
  "/api/impulse-guards/:id",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const id = Number(req.params.id);
    const result = await db.run(`DELETE FROM impulse_guards WHERE id = ? AND user_id = ?`, id, req.user.id);
    if (result.changes === 0) return res.status(404).json({ error: "Impulse guard item not found" });
    res.json({ ok: true });
  })
);

app.get(
  "/api/households/me",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const month = String(req.query.month || monthKey());
    const household = await getHouseholdContext(db, req.user.id, month);
    res.json({ household });
  })
);

app.post(
  "/api/households",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = householdCreateSchema.parse(req.body || {});

    const membership = await db.get(`SELECT household_id FROM household_members WHERE user_id = ?`, req.user.id);
    if (membership) return res.status(409).json({ error: "You are already in a household" });

    const ts = nowIso();
    let inserted = null;
    for (let i = 0; i < 4; i += 1) {
      try {
        inserted = await db.run(
          `INSERT INTO households (name, invite_code, owner_user_id, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?)`,
          payload.name,
          generateInviteCode(),
          req.user.id,
          ts,
          ts
        );
        break;
      } catch (error) {
        if (!String(error.message || "").includes("UNIQUE")) throw error;
      }
    }
    if (!inserted) return res.status(500).json({ error: "Unable to generate household invite code" });

    await db.run(
      `INSERT INTO household_members (household_id, user_id, role, created_at)
       VALUES (?, ?, 'owner', ?)`,
      inserted.lastID,
      req.user.id,
      ts
    );

    const household = await getHouseholdContext(db, req.user.id, monthKey());
    res.status(201).json({ household });
  })
);

app.post(
  "/api/households/join",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = householdJoinSchema.parse(req.body || {});
    const inviteCode = String(payload.inviteCode || "").trim().toUpperCase();
    const membership = await db.get(`SELECT household_id FROM household_members WHERE user_id = ?`, req.user.id);
    if (membership) return res.status(409).json({ error: "You are already in a household" });

    const household = await db.get(`SELECT * FROM households WHERE invite_code = ?`, inviteCode);
    if (!household) return res.status(404).json({ error: "Invalid invite code" });

    await db.run(
      `INSERT INTO household_members (household_id, user_id, role, created_at)
       VALUES (?, ?, 'member', ?)`,
      household.id,
      req.user.id,
      nowIso()
    );
    const data = await getHouseholdContext(db, req.user.id, monthKey());
    res.json({ household: data });
  })
);

app.post(
  "/api/households/leave",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const membership = await db.get(
      `SELECT hm.household_id, hm.role, h.owner_user_id
       FROM household_members hm
       JOIN households h ON h.id = hm.household_id
       WHERE hm.user_id = ?`,
      req.user.id
    );
    if (!membership) return res.status(404).json({ error: "Not in a household" });

    await db.exec("BEGIN");
    try {
      if (membership.role === "owner") {
        const successor = await db.get(
          `SELECT user_id
           FROM household_members
           WHERE household_id = ? AND user_id <> ?
           ORDER BY created_at ASC
           LIMIT 1`,
          membership.household_id,
          req.user.id
        );
        if (successor) {
          await db.run(
            `UPDATE households
             SET owner_user_id = ?, updated_at = ?
             WHERE id = ?`,
            successor.user_id,
            nowIso(),
            membership.household_id
          );
          await db.run(
            `UPDATE household_members
             SET role = 'owner'
             WHERE household_id = ? AND user_id = ?`,
            membership.household_id,
            successor.user_id
          );
          await db.run(`DELETE FROM household_members WHERE household_id = ? AND user_id = ?`, membership.household_id, req.user.id);
        } else {
          await db.run(`DELETE FROM households WHERE id = ?`, membership.household_id);
        }
      } else {
        await db.run(`DELETE FROM household_members WHERE household_id = ? AND user_id = ?`, membership.household_id, req.user.id);
      }
      await db.exec("COMMIT");
    } catch (error) {
      await db.exec("ROLLBACK");
      throw error;
    }

    res.json({ ok: true });
  })
);

app.post(
  "/api/households/refresh-invite",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const membership = await db.get(
      `SELECT hm.household_id, hm.role
       FROM household_members hm
       WHERE hm.user_id = ?`,
      req.user.id
    );
    if (!membership) return res.status(404).json({ error: "Not in a household" });
    if (membership.role !== "owner") return res.status(403).json({ error: "Only owner can refresh invite code" });

    let updated = false;
    for (let i = 0; i < 4; i += 1) {
      try {
        await db.run(
          `UPDATE households SET invite_code = ?, updated_at = ? WHERE id = ?`,
          generateInviteCode(),
          nowIso(),
          membership.household_id
        );
        updated = true;
        break;
      } catch (error) {
        if (!String(error.message || "").includes("UNIQUE")) throw error;
      }
    }
    if (!updated) return res.status(500).json({ error: "Unable to refresh invite code" });

    const household = await getHouseholdContext(db, req.user.id, monthKey());
    res.json({ household });
  })
);

app.get(
  "/api/admin/ai/config",
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    const view = await buildAdminAiConfigView(db);
    res.json(view);
  })
);

app.patch(
  "/api/admin/ai/config",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const confirmed = await verifyAdminPasswordConfirmation(db, req, res, "admin_ai_config_patch");
    if (confirmed !== true) return confirmed;
    const payload = adminAiConfigUpdateSchema.parse(req.body || {});
    const existingRule = await getAdminRule(db, ADMIN_RULE_AI_CONFIG_KEY);
    let existing = {};
    if (existingRule?.rule_json) {
      try {
        existing = JSON.parse(existingRule.rule_json) || {};
      } catch (_error) {
        existing = {};
      }
    }

    const nextApiKeyEncrypted = payload.clearApiKey
      ? ""
      : payload.apiKey
        ? encryptSecret(payload.apiKey)
        : String(existing.apiKeyEncrypted || "");
    const candidateBaseUrl = payload.baseUrl || existing.baseUrl || AI_BASE_URL;
    const validatedBaseUrl = validateAiBaseUrlForSecurity(candidateBaseUrl);
    if (!validatedBaseUrl.ok) {
      return res.status(400).json({ error: validatedBaseUrl.error });
    }
    const nextRule = {
      provider: payload.provider || existing.provider || AI_PROVIDER,
      baseUrl: validatedBaseUrl.normalized,
      model: payload.model || existing.model || AI_MODEL,
      apiKeyEncrypted: nextApiKeyEncrypted,
    };
    await upsertAdminRule(db, ADMIN_RULE_AI_CONFIG_KEY, nextRule, req.user.id);
    const view = await buildAdminAiConfigView(db);
    res.json({ ok: true, ...view });
  })
);

app.post(
  "/api/admin/ai/config/test",
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    const config = await getResolvedAiConfig(db);
    const validatedBaseUrl = validateAiBaseUrlForSecurity(config.baseUrl);
    if (!validatedBaseUrl.ok) {
      return res.status(400).json({ ok: false, error: validatedBaseUrl.error });
    }
    if (!config.apiKey) {
      return res.status(400).json({ ok: false, error: "No API key configured" });
    }

    const endpoint = `${validatedBaseUrl.normalized}/chat/completions`;
    const controller = new AbortController();
    const timeoutMs = Math.min(15000, Math.max(3000, AI_TIMEOUT_MS));
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = Date.now();
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          messages: [{ role: "user", content: "Reply with OK only." }],
          max_tokens: 8,
          temperature: 0,
        }),
        signal: controller.signal,
      });
      const responseBody = await response.text().catch(() => "");
      if (!response.ok) {
        return res.status(400).json({
          ok: false,
          status: response.status,
          error: `LLM test failed: ${response.status}`,
          detail: responseBody.slice(0, 220),
          latencyMs: Date.now() - startedAt,
        });
      }

      return res.json({
        ok: true,
        status: response.status,
        latencyMs: Date.now() - startedAt,
      });
    } catch (error) {
      const isAbort = String(error?.name || "").toLowerCase() === "aborterror";
      return res.status(400).json({
        ok: false,
        error: isAbort ? "LLM test timed out" : String(error?.message || "LLM test failed"),
        latencyMs: Date.now() - startedAt,
      });
    } finally {
      clearTimeout(timeoutId);
    }
  })
);

if (!COMMUNITY_FEATURE_ENABLED) {
  app.use("/api/community", (_req, res) => {
    res.status(410).json({ error: "Community feature has been removed" });
  });

  app.use("/api/admin/mod", (_req, res) => {
    res.status(410).json({ error: "Community moderation feature has been removed" });
  });
}

app.get(
  "/api/community/terms",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const accepted = await hasAcceptedUgcTerms(db, req.user.id);
    res.json({
      accepted,
      guidelines: [
        "禁止发布违法、骚扰、仇恨、诈骗或露骨内容",
        "禁止发布他人隐私与个人敏感信息",
        "如发现违规内容，请使用举报功能",
      ],
    });
  })
);

app.post(
  "/api/community/terms/accept",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = communityTermsSchema.parse(req.body);
    if (!payload.accepted) {
      return res.status(400).json({ error: "You must accept terms to post community content" });
    }
    const ts = nowIso();
    await db.run(`UPDATE users SET accepted_ugc_terms_at = ?, updated_at = ? WHERE id = ?`, ts, ts, req.user.id);
    res.json({ accepted: true, acceptedAt: ts });
  })
);

app.post(
  "/api/community/posts",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    if (!(await assertCommunityWriteAllowed(db, req, res))) return;
    const accepted = await hasAcceptedUgcTerms(db, req.user.id);
    if (!accepted) {
      return res.status(403).json({ error: "Please accept community terms before posting" });
    }

    const payload = communityPostSchema.parse(req.body);
    const title = payload.title.trim();
    const content = payload.content.trim();
    const blockedWord = containsBlockedPhrase(`${title} ${content}`);
    if (blockedWord) {
      return res.status(400).json({ error: "Content may violate community guidelines" });
    }
    const spam = scoreSpamRisk(`${title} ${content}`);
    const moderationStatus = spam.riskLevel === "high" ? "hidden" : "visible";

    const ts = nowIso();
    const inserted = await db.run(
      `INSERT INTO community_posts (
         user_id, title, content, spam_score, risk_level, moderation_status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      req.user.id,
      title,
      content,
      spam.spamScore,
      spam.riskLevel,
      moderationStatus,
      ts,
      ts
    );

    const post = await db.get(
      `SELECT p.id, p.title, p.content, p.created_at, p.updated_at, p.spam_score, p.risk_level, p.moderation_status,
              u.id AS author_id, COALESCE(u.nickname, u.email) AS author_name
       FROM community_posts p
       JOIN users u ON u.id = p.user_id
       WHERE p.id = ?`,
      inserted.lastID
    );
    if (post.moderation_status === "hidden") {
      const alert = await createModerationAlert(db, {
        sourceType: "community_post",
        sourceId: post.id,
        severity: "high",
        title: "High-risk community post queued",
        summary: `Post #${post.id} by ${post.author_name} needs review`,
      });
      await sendPushToAdmins(
        db,
        {
          title: "Community Risk Alert",
          body: `Post #${post.id} requires moderation review.`,
          url: "/#tab-mine",
          tag: `mod-alert-${alert.id}`,
          alertId: alert.id,
        },
        {
          type: "moderation_alert",
          title: "Community Risk Alert",
          body: `Post #${post.id} requires moderation review.`,
        }
      );
      return res.status(202).json({
        ...post,
        message: "Post queued for moderation due to risk signals",
      });
    }
    res.status(201).json(post);
  })
);

app.get(
  "/api/community/posts",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const offset = Math.max(0, Number(req.query.offset || 0));

    const rows = await db.all(
      `SELECT p.id, p.title, p.content, p.created_at, p.updated_at,
              u.id AS author_id, COALESCE(u.nickname, u.email) AS author_name,
              CASE WHEN p.user_id = ? THEN 1 ELSE 0 END AS is_mine,
              COALESCE(l.like_count, 0) AS like_count,
              COALESCE(c.comment_count, 0) AS comment_count,
              CASE WHEN lm.id IS NULL THEN 0 ELSE 1 END AS liked_by_me
       FROM community_posts p
       JOIN users u ON u.id = p.user_id
       LEFT JOIN (
         SELECT post_id, COUNT(*) AS like_count
         FROM community_post_likes
         GROUP BY post_id
       ) l ON l.post_id = p.id
       LEFT JOIN (
         SELECT post_id, COUNT(*) AS comment_count
         FROM community_comments
         WHERE is_deleted = 0
         GROUP BY post_id
       ) c ON c.post_id = p.id
       LEFT JOIN community_post_likes lm
         ON lm.post_id = p.id AND lm.user_id = ?
       LEFT JOIN user_blocks ub
         ON ub.user_id = ? AND ub.blocked_user_id = p.user_id
       WHERE p.is_deleted = 0
         AND p.moderation_status = 'visible'
         AND ub.id IS NULL
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      req.user.id,
      req.user.id,
      req.user.id,
      limit,
      offset
    );
    res.json(rows);
  })
);

app.post(
  "/api/community/posts/:id/comments",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    if (!(await assertCommunityWriteAllowed(db, req, res))) return;
    const postId = Number(req.params.id);
    const payload = communityCommentSchema.parse(req.body);
    const post = await db.get(
      `SELECT id, user_id, is_deleted, moderation_status FROM community_posts WHERE id = ?`,
      postId
    );
    if (!post || Number(post.is_deleted) === 1 || post.moderation_status !== "visible") {
      return res.status(404).json({ error: "Post not found" });
    }

    const blockedWord = containsBlockedPhrase(payload.content);
    if (blockedWord) {
      return res.status(400).json({ error: "Comment may violate community guidelines" });
    }

    const spam = scoreSpamRisk(payload.content);
    const ts = nowIso();
    const inserted = await db.run(
      `INSERT INTO community_comments (
         post_id, user_id, content, spam_score, risk_level, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      postId,
      req.user.id,
      payload.content.trim(),
      spam.spamScore,
      spam.riskLevel,
      ts,
      ts
    );
    const comment = await db.get(
      `SELECT c.id, c.post_id, c.content, c.created_at, c.updated_at,
              c.spam_score, c.risk_level,
              u.id AS author_id, COALESCE(u.nickname, u.email) AS author_name,
              CASE WHEN c.user_id = ? THEN 1 ELSE 0 END AS is_mine
       FROM community_comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.id = ?`,
      req.user.id,
      inserted.lastID
    );
    res.status(201).json(comment);
  })
);

app.get(
  "/api/community/posts/:id/comments",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const postId = Number(req.params.id);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 30)));
    const offset = Math.max(0, Number(req.query.offset || 0));
    const rows = await db.all(
      `SELECT c.id, c.post_id, c.content, c.created_at, c.updated_at,
              u.id AS author_id, COALESCE(u.nickname, u.email) AS author_name,
              CASE WHEN c.user_id = ? THEN 1 ELSE 0 END AS is_mine
       FROM community_comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ? AND c.is_deleted = 0
       ORDER BY c.created_at ASC, c.id ASC
       LIMIT ? OFFSET ?`,
      req.user.id,
      postId,
      limit,
      offset
    );
    res.json(rows);
  })
);

app.patch(
  "/api/community/comments/:id",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const commentId = Number(req.params.id);
    const action = String(req.body?.action || "");
    if (action !== "delete") return res.status(400).json({ error: "Unsupported action" });

    const comment = await db.get(`SELECT id, user_id FROM community_comments WHERE id = ?`, commentId);
    if (!comment) return res.status(404).json({ error: "Comment not found" });

    const role = await resolveUserRole(db, req.user.id, req.user.email);
    const canDelete = Number(comment.user_id) === req.user.id || role.isAdmin;
    if (!canDelete) return res.status(403).json({ error: "Forbidden" });

    await db.run(
      `UPDATE community_comments SET is_deleted = 1, updated_at = ? WHERE id = ?`,
      nowIso(),
      commentId
    );
    res.json({ ok: true });
  })
);

app.post(
  "/api/community/posts/:id/likes",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    if (!(await assertCommunityWriteAllowed(db, req, res))) return;
    const postId = Number(req.params.id);
    const post = await db.get(
      `SELECT id, is_deleted, moderation_status FROM community_posts WHERE id = ?`,
      postId
    );
    if (!post || Number(post.is_deleted) === 1 || post.moderation_status !== "visible") {
      return res.status(404).json({ error: "Post not found" });
    }
    await db.run(
      `INSERT INTO community_post_likes (post_id, user_id, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT(post_id, user_id) DO NOTHING`,
      postId,
      req.user.id,
      nowIso()
    );
    const row = await db.get(`SELECT COUNT(*) AS like_count FROM community_post_likes WHERE post_id = ?`, postId);
    res.status(201).json({ likeCount: Number(row?.like_count || 0) });
  })
);

app.delete(
  "/api/community/posts/:id/likes",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const postId = Number(req.params.id);
    await db.run(`DELETE FROM community_post_likes WHERE post_id = ? AND user_id = ?`, postId, req.user.id);
    const row = await db.get(`SELECT COUNT(*) AS like_count FROM community_post_likes WHERE post_id = ?`, postId);
    res.json({ likeCount: Number(row?.like_count || 0) });
  })
);

app.post(
  "/api/community/reports",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    if (!(await assertCommunityWriteAllowed(db, req, res))) return;
    const payload = communityReportSchema.parse(req.body);

    if (!payload.targetPostId && !payload.targetUserId) {
      return res.status(400).json({ error: "targetPostId or targetUserId is required" });
    }

    if (payload.targetPostId) {
      const post = await db.get(`SELECT id, user_id FROM community_posts WHERE id = ?`, payload.targetPostId);
      if (!post || Number(post.user_id) === req.user.id) {
        return res.status(400).json({ error: "Invalid targetPostId" });
      }
    }

    if (payload.targetUserId && payload.targetUserId === req.user.id) {
      return res.status(400).json({ error: "Cannot report yourself" });
    }

    const ts = nowIso();
    const inserted = await db.run(
      `INSERT INTO community_reports
         (reporter_user_id, target_post_id, target_user_id, reason, note, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      req.user.id,
      payload.targetPostId || null,
      payload.targetUserId || null,
      payload.reason.trim(),
      payload.note.trim(),
      ts,
      ts
    );
    res.status(201).json({ id: inserted.lastID, ok: true });
  })
);

app.post(
  "/api/community/blocks",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    if (!(await assertCommunityWriteAllowed(db, req, res))) return;
    const payload = communityBlockSchema.parse(req.body);
    if (payload.blockedUserId === req.user.id) {
      return res.status(400).json({ error: "Cannot block yourself" });
    }
    const exists = await db.get(`SELECT id FROM users WHERE id = ?`, payload.blockedUserId);
    if (!exists) return res.status(404).json({ error: "User not found" });

    await db.run(
      `INSERT INTO user_blocks (user_id, blocked_user_id, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id, blocked_user_id) DO NOTHING`,
      req.user.id,
      payload.blockedUserId,
      nowIso()
    );
    res.status(201).json({ ok: true });
  })
);

app.get(
  "/api/community/blocks",
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const rows = await db.all(
      `SELECT b.blocked_user_id, COALESCE(u.nickname, u.email) AS blocked_user_name, b.created_at
       FROM user_blocks b
       JOIN users u ON u.id = b.blocked_user_id
       WHERE b.user_id = ?
       ORDER BY b.created_at DESC`,
      req.user.id
    );
    res.json(rows);
  })
);

app.delete(
  "/api/community/blocks/:blockedUserId",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const blockedUserId = Number(req.params.blockedUserId);
    await db.run(`DELETE FROM user_blocks WHERE user_id = ? AND blocked_user_id = ?`, req.user.id, blockedUserId);
    res.json({ ok: true });
  })
);

app.patch(
  "/api/community/posts/:id",
  communityWriteLimiter,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const postId = Number(req.params.id);
    const action = String(req.body?.action || "");

    if (action === "delete") {
      const result = await db.run(
        `UPDATE community_posts
         SET is_deleted = 1, updated_at = ?
         WHERE id = ? AND user_id = ? AND is_deleted = 0`,
        nowIso(),
        postId,
        req.user.id
      );
      if (result.changes === 0) {
        return res.status(404).json({ error: "Post not found" });
      }
      return res.json({ ok: true });
    }

    return res.status(400).json({ error: "Unsupported action" });
  })
);

app.get(
  "/api/admin/mod/reports",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const status = String(req.query.status || "open");
    const format = String(req.query.format || "json").toLowerCase();
    const wantsCsv = format === "csv";
    const { limit, offset, paged } = readPaginationQuery(req, 50, 200);
    const range = readDateRangeQuery(req);
    if (range.error) return res.status(400).json({ error: range.error });
    const fromIso = range.fromIso || "";
    const toIso = range.toIso || "";
    const rows = await db.all(
      `SELECT r.id, r.reason, r.note, r.status, r.created_at, r.updated_at,
              r.target_post_id, r.target_user_id,
              COALESCE(ru.nickname, ru.email) AS reporter_name,
              p.title AS post_title,
              COALESCE(tu.nickname, tu.email) AS target_user_name
       FROM community_reports r
       JOIN users ru ON ru.id = r.reporter_user_id
       LEFT JOIN community_posts p ON p.id = r.target_post_id
       LEFT JOIN users tu ON tu.id = r.target_user_id
       WHERE (? = 'all' OR r.status = ?)
         AND (? = '' OR r.created_at >= ?)
         AND (? = '' OR r.created_at <= ?)
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT ? OFFSET ?`,
      status,
      status,
      fromIso,
      fromIso,
      toIso,
      toIso,
      limit,
      offset
    );
    if (wantsCsv) {
      return sendCsv(res, "admin_reports.csv", rows, [
        { key: "id", label: "id" },
        { key: "status", label: "status" },
        { key: "reason", label: "reason" },
        { key: "reporter_name", label: "reporter_name" },
        { key: "post_title", label: "post_title" },
        { key: "target_user_name", label: "target_user_name" },
        { key: "created_at", label: "created_at" },
        { key: "updated_at", label: "updated_at" },
        { key: "note", label: "note" },
      ]);
    }
    if (!paged) return res.json(rows);
    const countRow = await db.get(
      `SELECT COUNT(*) AS count
       FROM community_reports r
       WHERE (? = 'all' OR r.status = ?)
         AND (? = '' OR r.created_at >= ?)
         AND (? = '' OR r.created_at <= ?)`,
      status,
      status,
      fromIso,
      fromIso,
      toIso,
      toIso
    );
    const total = Number(countRow?.count || 0);
    return res.json({
      items: rows,
      page: {
        limit,
        offset,
        total,
        hasMore: offset + rows.length < total,
      },
    });
  })
);

app.get(
  "/api/admin/mod/stats",
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const db = await getDb();
    const [openReportsRow, hiddenPostsRow, suspendedUsersRow, openAlertsRow, authFail24hRow] = await Promise.all([
      db.get(`SELECT COUNT(*) AS count FROM community_reports WHERE status = 'open'`),
      db.get(`SELECT COUNT(*) AS count FROM community_posts WHERE moderation_status = 'hidden' AND is_deleted = 0`),
      db.get(`SELECT COUNT(*) AS count FROM users WHERE is_suspended = 1`),
      db.get(`SELECT COUNT(*) AS count FROM moderation_alerts WHERE status = 'open'`),
      db.get(
        `SELECT COUNT(*) AS count
         FROM auth_events
         WHERE result = 'failed' AND created_at >= ?`,
        dayjs().subtract(24, "hour").toISOString()
      ),
    ]);

    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      days.push(dayjs().subtract(i, "day").format("YYYY-MM-DD"));
    }

    const postsByDayRows = await db.all(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM community_posts
       WHERE created_at >= ?
       GROUP BY substr(created_at, 1, 10)`,
      dayjs().subtract(6, "day").startOf("day").toISOString()
    );
    const reportsByDayRows = await db.all(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
       FROM community_reports
       WHERE created_at >= ?
       GROUP BY substr(created_at, 1, 10)`,
      dayjs().subtract(6, "day").startOf("day").toISOString()
    );

    const postsMap = new Map(postsByDayRows.map((x) => [x.day, Number(x.count)]));
    const reportsMap = new Map(reportsByDayRows.map((x) => [x.day, Number(x.count)]));
    const daily = days.map((day) => ({
      day,
      posts: postsMap.get(day) || 0,
      reports: reportsMap.get(day) || 0,
    }));

    const highRisk7d = await db.get(
      `SELECT COUNT(*) AS count
       FROM community_posts
       WHERE risk_level = 'high' AND created_at >= ?`,
      dayjs().subtract(6, "day").startOf("day").toISOString()
    );

    res.json({
      openReports: Number(openReportsRow?.count || 0),
      hiddenPosts: Number(hiddenPostsRow?.count || 0),
      suspendedUsers: Number(suspendedUsersRow?.count || 0),
      openAlerts: Number(openAlertsRow?.count || 0),
      authFailed24h: Number(authFail24hRow?.count || 0),
      highRiskPosts7d: Number(highRisk7d?.count || 0),
      daily,
    });
  })
);

app.get(
  "/api/admin/users",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const q = String(req.query.q || "").trim().toLowerCase();
    const role = String(req.query.role || "all");
    const suspended = String(req.query.suspended || "all");
    const format = String(req.query.format || "json").toLowerCase();
    const wantsCsv = format === "csv";
    const { limit, offset, paged } = readPaginationQuery(req, 50, 200);
    const range = readDateRangeQuery(req);
    if (range.error) return res.status(400).json({ error: range.error });
    const fromIso = range.fromIso || "";
    const toIso = range.toIso || "";
    const validRole = ["all", "admin", "non_admin"].includes(role) ? role : "all";
    const validSuspended = ["all", "yes", "no"].includes(suspended) ? suspended : "all";
    const qLike = `%${q}%`;
    const since24h = dayjs().subtract(24, "hour").toISOString();
    const rows = await db.all(
      `SELECT u.id, u.email, u.nickname, u.is_admin, u.is_suspended, u.created_at, u.updated_at, u.accepted_ugc_terms_at,
              (
                SELECT COUNT(*) FROM auth_events ae
                WHERE ae.email = u.email
                  AND ae.result = 'failed'
                  AND ae.created_at >= ?
              ) AS failed_auth_24h
       FROM users u
       WHERE (? = '' OR lower(u.email) LIKE ? OR lower(COALESCE(u.nickname, '')) LIKE ?)
         AND (? = 'all' OR (? = 'admin' AND u.is_admin = 1) OR (? = 'non_admin' AND u.is_admin = 0))
         AND (? = 'all' OR (? = 'yes' AND u.is_suspended = 1) OR (? = 'no' AND u.is_suspended = 0))
         AND (? = '' OR u.created_at >= ?)
         AND (? = '' OR u.created_at <= ?)
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT ? OFFSET ?`,
      since24h,
      q,
      qLike,
      qLike,
      validRole,
      validRole,
      validRole,
      validSuspended,
      validSuspended,
      validSuspended,
      fromIso,
      fromIso,
      toIso,
      toIso,
      limit,
      offset
    );
    const items = rows.map((x) => ({
      ...x,
      is_admin: Number(x.is_admin || 0) === 1 || isAdminEmail(x.email) ? 1 : 0,
      is_suspended: Number(x.is_suspended || 0) === 1 ? 1 : 0,
      failed_auth_24h: Number(x.failed_auth_24h || 0),
    }));
    if (wantsCsv) {
      return sendCsv(res, "admin_users.csv", items, [
        { key: "id", label: "id" },
        { key: "email", label: "email" },
        { key: "nickname", label: "nickname" },
        { key: "is_admin", label: "is_admin" },
        { key: "is_suspended", label: "is_suspended" },
        { key: "failed_auth_24h", label: "failed_auth_24h" },
        { key: "created_at", label: "created_at" },
        { key: "updated_at", label: "updated_at" },
      ]);
    }
    if (!paged) return res.json(items);
    const countRow = await db.get(
      `SELECT COUNT(*) AS count
       FROM users u
       WHERE (? = '' OR lower(u.email) LIKE ? OR lower(COALESCE(u.nickname, '')) LIKE ?)
         AND (? = 'all' OR (? = 'admin' AND u.is_admin = 1) OR (? = 'non_admin' AND u.is_admin = 0))
         AND (? = 'all' OR (? = 'yes' AND u.is_suspended = 1) OR (? = 'no' AND u.is_suspended = 0))
         AND (? = '' OR u.created_at >= ?)
         AND (? = '' OR u.created_at <= ?)`,
      q,
      qLike,
      qLike,
      validRole,
      validRole,
      validRole,
      validSuspended,
      validSuspended,
      validSuspended,
      fromIso,
      fromIso,
      toIso,
      toIso
    );
    const total = Number(countRow?.count || 0);
    return res.json({
      items,
      page: {
        limit,
        offset,
        total,
        hasMore: offset + items.length < total,
      },
    });
  })
);

app.get(
  "/api/admin/security/auth-events",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const format = String(req.query.format || "json").toLowerCase();
    const wantsCsv = format === "csv";
    const { limit, offset, paged } = readPaginationQuery(req, 100, 300);
    const range = readDateRangeQuery(req);
    if (range.error) return res.status(400).json({ error: range.error });
    const fromIso = range.fromIso || "";
    const toIso = range.toIso || "";
    const eventType = String(req.query.type || "all");
    const rows = await db.all(
      `SELECT id, user_id, email, event_type, result, ip, user_agent, details, created_at
       FROM auth_events
       WHERE (? = 'all' OR event_type = ?)
         AND (? = '' OR created_at >= ?)
         AND (? = '' OR created_at <= ?)
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      eventType,
      eventType,
      fromIso,
      fromIso,
      toIso,
      toIso,
      limit,
      offset
    );
    if (wantsCsv) {
      return sendCsv(res, "admin_auth_events.csv", rows, [
        { key: "id", label: "id" },
        { key: "event_type", label: "event_type" },
        { key: "result", label: "result" },
        { key: "email", label: "email" },
        { key: "ip", label: "ip" },
        { key: "created_at", label: "created_at" },
        { key: "details", label: "details" },
      ]);
    }
    if (!paged) return res.json(rows);
    const countRow = await db.get(
      `SELECT COUNT(*) AS count
       FROM auth_events
       WHERE (? = 'all' OR event_type = ?)
         AND (? = '' OR created_at >= ?)
         AND (? = '' OR created_at <= ?)`,
      eventType,
      eventType,
      fromIso,
      fromIso,
      toIso,
      toIso
    );
    const total = Number(countRow?.count || 0);
    return res.json({
      items: rows,
      page: {
        limit,
        offset,
        total,
        hasMore: offset + rows.length < total,
      },
    });
  })
);

app.get(
  "/api/admin/mod/alerts",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const status = String(req.query.status || "open");
    const format = String(req.query.format || "json").toLowerCase();
    const wantsCsv = format === "csv";
    const { limit, offset, paged } = readPaginationQuery(req, 50, 200);
    const range = readDateRangeQuery(req);
    if (range.error) return res.status(400).json({ error: range.error });
    const fromIso = range.fromIso || "";
    const toIso = range.toIso || "";
    const rows = await db.all(
      `SELECT *
       FROM moderation_alerts
       WHERE (? = 'all' OR status = ?)
         AND (? = '' OR created_at >= ?)
         AND (? = '' OR created_at <= ?)
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      status,
      status,
      fromIso,
      fromIso,
      toIso,
      toIso,
      limit,
      offset
    );
    if (wantsCsv) {
      return sendCsv(res, "admin_alerts.csv", rows, [
        { key: "id", label: "id" },
        { key: "source_type", label: "source_type" },
        { key: "source_id", label: "source_id" },
        { key: "severity", label: "severity" },
        { key: "title", label: "title" },
        { key: "status", label: "status" },
        { key: "created_at", label: "created_at" },
        { key: "updated_at", label: "updated_at" },
        { key: "summary", label: "summary" },
      ]);
    }
    if (!paged) return res.json(rows);
    const countRow = await db.get(
      `SELECT COUNT(*) AS count
       FROM moderation_alerts
       WHERE (? = 'all' OR status = ?)
         AND (? = '' OR created_at >= ?)
         AND (? = '' OR created_at <= ?)`,
      status,
      status,
      fromIso,
      fromIso,
      toIso,
      toIso
    );
    const total = Number(countRow?.count || 0);
    return res.json({
      items: rows,
      page: {
        limit,
        offset,
        total,
        hasMore: offset + rows.length < total,
      },
    });
  })
);

app.patch(
  "/api/admin/mod/alerts/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const alertId = Number(req.params.id);
    const payload = alertStatusSchema.parse(req.body || {});
    const updated = await db.run(
      `UPDATE moderation_alerts
       SET status = ?, updated_at = ?
       WHERE id = ?`,
      payload.status,
      nowIso(),
      alertId
    );
    if (updated.changes === 0) return res.status(404).json({ error: "Alert not found" });
    await logModerationAction(db, req.user.id, "alert", alertId, `alert_${payload.status}`);
    res.json({ ok: true });
  })
);

app.post(
  "/api/admin/mod/alerts/bulk-action",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = adminBulkAlertActionSchema.parse(req.body || {});
    const ids = [...new Set(payload.ids.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0))];
    let updated = 0;
    let notFound = 0;
    const existingIds = new Set();
    for (const id of ids) {
      const row = await db.get(`SELECT id FROM moderation_alerts WHERE id = ?`, id);
      if (row?.id) existingIds.add(Number(row.id));
    }
    if (payload.dryRun) {
      const dryNotFound = ids.length - existingIds.size;
      return res.json({
        ok: true,
        dryRun: true,
        requested: ids.length,
        preview: {
          willUpdate: existingIds.size,
          notFound: dryNotFound,
          status: payload.status,
        },
      });
    }
    for (const alertId of ids) {
      const result = await db.run(
        `UPDATE moderation_alerts
         SET status = ?, updated_at = ?
         WHERE id = ?`,
        payload.status,
        nowIso(),
        alertId
      );
      if (Number(result.changes || 0) <= 0) {
        notFound += 1;
        continue;
      }
      await logModerationAction(db, req.user.id, "alert", alertId, `alert_${payload.status}_bulk`);
      updated += 1;
    }
    res.json({ ok: true, dryRun: false, updated, notFound, requested: ids.length });
  })
);

app.get(
  "/api/admin/mod/actions",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const format = String(req.query.format || "json").toLowerCase();
    const wantsCsv = format === "csv";
    const { limit, offset, paged } = readPaginationQuery(req, 50, 200);
    const range = readDateRangeQuery(req);
    if (range.error) return res.status(400).json({ error: range.error });
    const fromIso = range.fromIso || "";
    const toIso = range.toIso || "";
    const rows = await db.all(
      `SELECT a.id, a.target_type, a.target_id, a.action, a.note, a.created_at,
              COALESCE(u.nickname, u.email) AS admin_name
       FROM community_moderation_actions a
       JOIN users u ON u.id = a.admin_user_id
       WHERE (? = '' OR a.created_at >= ?)
         AND (? = '' OR a.created_at <= ?)
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ? OFFSET ?`,
      fromIso,
      fromIso,
      toIso,
      toIso,
      limit,
      offset
    );
    if (wantsCsv) {
      return sendCsv(res, "admin_actions.csv", rows, [
        { key: "id", label: "id" },
        { key: "admin_name", label: "admin_name" },
        { key: "target_type", label: "target_type" },
        { key: "target_id", label: "target_id" },
        { key: "action", label: "action" },
        { key: "created_at", label: "created_at" },
        { key: "note", label: "note" },
      ]);
    }
    if (!paged) return res.json(rows);
    const countRow = await db.get(
      `SELECT COUNT(*) AS count
       FROM community_moderation_actions
       WHERE (? = '' OR created_at >= ?)
         AND (? = '' OR created_at <= ?)`,
      fromIso,
      fromIso,
      toIso,
      toIso
    );
    const total = Number(countRow?.count || 0);
    return res.json({
      items: rows,
      page: {
        limit,
        offset,
        total,
        hasMore: offset + rows.length < total,
      },
    });
  })
);

app.patch(
  "/api/admin/mod/reports/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const reportId = Number(req.params.id);
    const payload = adminReportActionSchema.parse(req.body || {});
    const report = await db.get(`SELECT * FROM community_reports WHERE id = ?`, reportId);
    if (!report) return res.status(404).json({ error: "Report not found" });

    if (payload.action === "hide_post" && report.target_post_id) {
      await db.run(
        `UPDATE community_posts SET moderation_status = 'hidden', updated_at = ? WHERE id = ?`,
        nowIso(),
        report.target_post_id
      );
      await logModerationAction(
        db,
        req.user.id,
        "post",
        Number(report.target_post_id),
        "hide_post_from_report",
        payload.note
      );
    }

    if (payload.action === "suspend_user") {
      const targetUserId = report.target_user_id || (
        await db.get(`SELECT user_id FROM community_posts WHERE id = ?`, report.target_post_id || -1)
      )?.user_id;
      if (targetUserId) {
        await db.run(`UPDATE users SET is_suspended = 1, updated_at = ? WHERE id = ?`, nowIso(), targetUserId);
        await logModerationAction(
          db,
          req.user.id,
          "user",
          Number(targetUserId),
          "suspend_user_from_report",
          payload.note
        );
      }
    }

    const nextStatus = payload.action === "dismiss" ? "dismissed" : "resolved";
    await db.run(`UPDATE community_reports SET status = ?, updated_at = ? WHERE id = ?`, nextStatus, nowIso(), reportId);
    await logModerationAction(db, req.user.id, "report", reportId, `report_${payload.action}`, payload.note);
    res.json({ ok: true, status: nextStatus });
  })
);

app.post(
  "/api/admin/mod/reports/bulk-action",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = adminBulkReportActionSchema.parse(req.body || {});
    const ids = [...new Set(payload.ids.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0))];
    let updated = 0;
    let notFound = 0;
    let willHidePost = 0;
    let willSuspendUser = 0;
    if (payload.dryRun) {
      for (const reportId of ids) {
        const report = await db.get(`SELECT * FROM community_reports WHERE id = ?`, reportId);
        if (!report) {
          notFound += 1;
          continue;
        }
        if (payload.action === "hide_post" && report.target_post_id) willHidePost += 1;
        if (payload.action === "suspend_user") {
          const targetUserId = report.target_user_id || (
            await db.get(`SELECT user_id FROM community_posts WHERE id = ?`, report.target_post_id || -1)
          )?.user_id;
          if (targetUserId) willSuspendUser += 1;
        }
        updated += 1;
      }
      return res.json({
        ok: true,
        dryRun: true,
        requested: ids.length,
        preview: {
          willUpdateReports: updated,
          notFound,
          willHidePost,
          willSuspendUser,
          action: payload.action,
        },
      });
    }
    for (const reportId of ids) {
      const report = await db.get(`SELECT * FROM community_reports WHERE id = ?`, reportId);
      if (!report) {
        notFound += 1;
        continue;
      }
      if (payload.action === "hide_post" && report.target_post_id) {
        await db.run(
          `UPDATE community_posts SET moderation_status = 'hidden', updated_at = ? WHERE id = ?`,
          nowIso(),
          report.target_post_id
        );
        await logModerationAction(db, req.user.id, "post", Number(report.target_post_id), "hide_post_from_report", payload.note);
      }
      if (payload.action === "suspend_user") {
        const targetUserId = report.target_user_id || (
          await db.get(`SELECT user_id FROM community_posts WHERE id = ?`, report.target_post_id || -1)
        )?.user_id;
        if (targetUserId) {
          await db.run(`UPDATE users SET is_suspended = 1, updated_at = ? WHERE id = ?`, nowIso(), targetUserId);
          await logModerationAction(db, req.user.id, "user", Number(targetUserId), "suspend_user_from_report", payload.note);
        }
      }
      const nextStatus = payload.action === "dismiss" ? "dismissed" : "resolved";
      await db.run(`UPDATE community_reports SET status = ?, updated_at = ? WHERE id = ?`, nextStatus, nowIso(), reportId);
      await logModerationAction(db, req.user.id, "report", reportId, `report_${payload.action}`, payload.note);
      updated += 1;
    }
    res.json({ ok: true, dryRun: false, updated, notFound, requested: ids.length });
  })
);

app.get(
  "/api/admin/mod/posts",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const risk = String(req.query.risk || "all");
    const status = String(req.query.status || "all");
    const format = String(req.query.format || "json").toLowerCase();
    const wantsCsv = format === "csv";
    const { limit, offset, paged } = readPaginationQuery(req, 50, 200);
    const range = readDateRangeQuery(req);
    if (range.error) return res.status(400).json({ error: range.error });
    const fromIso = range.fromIso || "";
    const toIso = range.toIso || "";
    const rows = await db.all(
      `SELECT p.id, p.title, p.content, p.created_at, p.updated_at,
              p.spam_score, p.risk_level, p.moderation_status, p.is_deleted,
              COALESCE(u.nickname, u.email) AS author_name, u.id AS author_id
       FROM community_posts p
       JOIN users u ON u.id = p.user_id
       WHERE (? = 'all' OR p.risk_level = ?)
         AND (? = 'all' OR p.moderation_status = ?)
         AND (? = '' OR p.created_at >= ?)
         AND (? = '' OR p.created_at <= ?)
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      risk,
      risk,
      status,
      status,
      fromIso,
      fromIso,
      toIso,
      toIso,
      limit,
      offset
    );
    if (wantsCsv) {
      return sendCsv(res, "admin_posts.csv", rows, [
        { key: "id", label: "id" },
        { key: "risk_level", label: "risk_level" },
        { key: "moderation_status", label: "moderation_status" },
        { key: "author_name", label: "author_name" },
        { key: "created_at", label: "created_at" },
        { key: "updated_at", label: "updated_at" },
        { key: "title", label: "title" },
      ]);
    }
    if (!paged) return res.json(rows);
    const countRow = await db.get(
      `SELECT COUNT(*) AS count
       FROM community_posts p
       WHERE (? = 'all' OR p.risk_level = ?)
         AND (? = 'all' OR p.moderation_status = ?)
         AND (? = '' OR p.created_at >= ?)
         AND (? = '' OR p.created_at <= ?)`,
      risk,
      risk,
      status,
      status,
      fromIso,
      fromIso,
      toIso,
      toIso
    );
    const total = Number(countRow?.count || 0);
    return res.json({
      items: rows,
      page: {
        limit,
        offset,
        total,
        hasMore: offset + rows.length < total,
      },
    });
  })
);

app.patch(
  "/api/admin/mod/posts/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const postId = Number(req.params.id);
    const payload = adminPostActionSchema.parse(req.body || {});
    if (payload.action === "hide") {
      await db.run(`UPDATE community_posts SET moderation_status = 'hidden', updated_at = ? WHERE id = ?`, nowIso(), postId);
      await logModerationAction(db, req.user.id, "post", postId, "hide_post");
      return res.json({ ok: true });
    }
    if (payload.action === "restore") {
      await db.run(`UPDATE community_posts SET moderation_status = 'visible', updated_at = ? WHERE id = ?`, nowIso(), postId);
      await logModerationAction(db, req.user.id, "post", postId, "restore_post");
      return res.json({ ok: true });
    }
    await db.run(`UPDATE community_posts SET is_deleted = 1, updated_at = ? WHERE id = ?`, nowIso(), postId);
    await logModerationAction(db, req.user.id, "post", postId, "hard_delete_post");
    return res.json({ ok: true });
  })
);

app.post(
  "/api/admin/mod/posts/bulk-action",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = adminBulkPostActionSchema.parse(req.body || {});
    const ids = [...new Set(payload.ids.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0))];
    let updated = 0;
    let notFound = 0;
    if (payload.dryRun) {
      for (const postId of ids) {
        const post = await db.get(`SELECT id FROM community_posts WHERE id = ?`, postId);
        if (!post) {
          notFound += 1;
        } else {
          updated += 1;
        }
      }
      return res.json({
        ok: true,
        dryRun: true,
        requested: ids.length,
        preview: {
          willUpdate: updated,
          notFound,
          action: payload.action,
        },
      });
    }
    for (const postId of ids) {
      const post = await db.get(`SELECT id FROM community_posts WHERE id = ?`, postId);
      if (!post) {
        notFound += 1;
        continue;
      }
      if (payload.action === "hide") {
        await db.run(`UPDATE community_posts SET moderation_status = 'hidden', updated_at = ? WHERE id = ?`, nowIso(), postId);
        await logModerationAction(db, req.user.id, "post", postId, "hide_post_bulk");
      } else if (payload.action === "restore") {
        await db.run(`UPDATE community_posts SET moderation_status = 'visible', updated_at = ? WHERE id = ?`, nowIso(), postId);
        await logModerationAction(db, req.user.id, "post", postId, "restore_post_bulk");
      } else {
        await db.run(`UPDATE community_posts SET is_deleted = 1, updated_at = ? WHERE id = ?`, nowIso(), postId);
        await logModerationAction(db, req.user.id, "post", postId, "hard_delete_post_bulk");
      }
      updated += 1;
    }
    res.json({ ok: true, dryRun: false, updated, notFound, requested: ids.length });
  })
);

app.patch(
  "/api/admin/mod/users/:id",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const confirmed = await verifyAdminPasswordConfirmation(db, req, res, "admin_mod_user_action");
    if (confirmed !== true) return confirmed;
    const userId = Number(req.params.id);
    const payload = adminUserActionSchema.parse(req.body || {});

    if (payload.action === "suspend") {
      await db.run(`UPDATE users SET is_suspended = 1, updated_at = ? WHERE id = ?`, nowIso(), userId);
      await logModerationAction(db, req.user.id, "user", userId, "suspend_user");
      return res.json({ ok: true });
    }
    if (payload.action === "unsuspend") {
      await db.run(`UPDATE users SET is_suspended = 0, updated_at = ? WHERE id = ?`, nowIso(), userId);
      await logModerationAction(db, req.user.id, "user", userId, "unsuspend_user");
      return res.json({ ok: true });
    }
    if (payload.action === "grant_admin") {
      await db.run(`UPDATE users SET is_admin = 1, updated_at = ? WHERE id = ?`, nowIso(), userId);
      await logModerationAction(db, req.user.id, "user", userId, "grant_admin");
      return res.json({ ok: true });
    }
    await db.run(`UPDATE users SET is_admin = 0, updated_at = ? WHERE id = ?`, nowIso(), userId);
    await logModerationAction(db, req.user.id, "user", userId, "revoke_admin");
    return res.json({ ok: true });
  })
);

app.post(
  "/api/admin/mod/users/bulk-action",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const payload = adminBulkUserActionSchema.parse(req.body || {});
    if (!payload.dryRun) {
      const confirmed = await verifyAdminPasswordConfirmation(db, req, res, "admin_mod_user_bulk_action");
      if (confirmed !== true) return confirmed;
    }
    const ids = [...new Set(payload.ids.map((x) => Number(x)).filter((x) => Number.isFinite(x) && x > 0))];
    let updated = 0;
    let notFound = 0;
    let skippedSelf = 0;
    if (payload.dryRun) {
      for (const userId of ids) {
        const user = await db.get(`SELECT id FROM users WHERE id = ?`, userId);
        if (!user) {
          notFound += 1;
          continue;
        }
        if ((payload.action === "suspend" || payload.action === "revoke_admin") && userId === req.user.id) {
          skippedSelf += 1;
          continue;
        }
        updated += 1;
      }
      return res.json({
        ok: true,
        dryRun: true,
        requested: ids.length,
        preview: {
          willUpdate: updated,
          notFound,
          skippedSelf,
          action: payload.action,
        },
      });
    }
    for (const userId of ids) {
      const user = await db.get(`SELECT id FROM users WHERE id = ?`, userId);
      if (!user) {
        notFound += 1;
        continue;
      }
      if ((payload.action === "suspend" || payload.action === "revoke_admin") && userId === req.user.id) {
        skippedSelf += 1;
        continue;
      }
      if (payload.action === "suspend") {
        await db.run(`UPDATE users SET is_suspended = 1, updated_at = ? WHERE id = ?`, nowIso(), userId);
        await logModerationAction(db, req.user.id, "user", userId, "suspend_user_bulk");
      } else if (payload.action === "unsuspend") {
        await db.run(`UPDATE users SET is_suspended = 0, updated_at = ? WHERE id = ?`, nowIso(), userId);
        await logModerationAction(db, req.user.id, "user", userId, "unsuspend_user_bulk");
      } else if (payload.action === "grant_admin") {
        await db.run(`UPDATE users SET is_admin = 1, updated_at = ? WHERE id = ?`, nowIso(), userId);
        await logModerationAction(db, req.user.id, "user", userId, "grant_admin_bulk");
      } else {
        await db.run(`UPDATE users SET is_admin = 0, updated_at = ? WHERE id = ?`, nowIso(), userId);
        await logModerationAction(db, req.user.id, "user", userId, "revoke_admin_bulk");
      }
      updated += 1;
    }
    res.json({ ok: true, dryRun: false, updated, notFound, skippedSelf, requested: ids.length });
  })
);

app.get(
  "/api/admin/jobs/runs",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const db = await getDb();
    const format = String(req.query.format || "json").toLowerCase();
    const wantsCsv = format === "csv";
    const { limit, offset, paged } = readPaginationQuery(req, 100, 200);
    const range = readDateRangeQuery(req);
    if (range.error) return res.status(400).json({ error: range.error });
    const fromIso = range.fromIso || "";
    const toIso = range.toIso || "";
    const rows = await db.all(
      `SELECT id, job_name, status, duration_ms, details, created_at
       FROM job_runs
       WHERE (? = '' OR created_at >= ?)
         AND (? = '' OR created_at <= ?)
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
      fromIso,
      fromIso,
      toIso,
      toIso,
      limit,
      offset
    );
    if (wantsCsv) {
      return sendCsv(res, "admin_job_runs.csv", rows, [
        { key: "id", label: "id" },
        { key: "job_name", label: "job_name" },
        { key: "status", label: "status" },
        { key: "duration_ms", label: "duration_ms" },
        { key: "created_at", label: "created_at" },
        { key: "details", label: "details" },
      ]);
    }
    if (!paged) return res.json(rows);
    const countRow = await db.get(
      `SELECT COUNT(*) AS count
       FROM job_runs
       WHERE (? = '' OR created_at >= ?)
         AND (? = '' OR created_at <= ?)`,
      fromIso,
      fromIso,
      toIso,
      toIso
    );
    const total = Number(countRow?.count || 0);
    return res.json({
      items: rows,
      page: {
        limit,
        offset,
        total,
        hasMore: offset + rows.length < total,
      },
    });
  })
);

app.post(
  "/api/admin/jobs/run",
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!JOBS_ENABLED) return res.status(503).json({ error: "Background jobs are disabled" });
    const db = await getDb();
    const confirmed = await verifyAdminPasswordConfirmation(db, req, res, "admin_run_job");
    if (confirmed !== true) return confirmed;
    const payload = adminRunJobSchema.parse(req.body || {});
    const handlers = {
      subscription_reminder_daily: runSubscriptionReminderJob,
      challenge_reminder_daily: runChallengeReminderJob,
      moderation_digest_hourly: runModerationDigestJob,
      sqlite_maintenance_daily: runDbMaintenanceJob,
    };
    const jobHandler = handlers[payload.jobName];
    if (!jobHandler) return res.status(400).json({ error: "Unsupported jobName" });
    await runNamedJob(payload.jobName, jobHandler);
    const row = await db.get(
      `SELECT id, job_name, status, duration_ms, details, created_at
       FROM job_runs
       WHERE job_name = ?
       ORDER BY id DESC
       LIMIT 1`,
      payload.jobName
    );
    res.json({ ok: true, run: row || null });
  })
);

async function runNamedJob(jobName, handler) {
  const db = await getDb();
  const started = Date.now();
  try {
    const details = await handler(db);
    await recordJobRun(db, jobName, "ok", Date.now() - started, details || "");
  } catch (error) {
    await recordJobRun(db, jobName, "error", Date.now() - started, String(error?.message || error));
    throw error;
  }
}

async function runSubscriptionReminderJob(db) {
  const users = await db.all(
    `SELECT DISTINCT user_id
     FROM subscriptions
     WHERE is_active = 1`
  );
  let notifiedUsers = 0;
  for (const row of users) {
    const reminders = await getSubscriptionReminders(db, Number(row.user_id), 1);
    if (reminders.length === 0) continue;
    const first = reminders[0];
    await sendPushToUser(
      db,
      Number(row.user_id),
      {
        title: "Subscription Reminder",
        body:
          reminders.length === 1
            ? `${first.name} bills in ${first.daysLeft} day(s).`
            : `${reminders.length} subscriptions are due soon.`,
        url: "/#tab-mine",
        tag: `subs-${dayjs().format("YYYY-MM-DD")}-${row.user_id}`,
      },
      {
        type: "subscription_reminder",
        title: "Subscription Reminder",
        body: `${reminders.length} subscriptions are due soon.`,
      }
    );
    notifiedUsers += 1;
  }
  return `subscription_reminder_users=${notifiedUsers}`;
}

async function runChallengeReminderJob(db) {
  const users = await db.all(
    `SELECT DISTINCT user_id
     FROM challenges
     WHERE status = 'active'`
  );
  let notifiedUsers = 0;
  for (const row of users) {
    const reminders = await getTodayChallengeReminders(db, Number(row.user_id));
    if (reminders.length === 0) continue;
    await sendPushToUser(
      db,
      Number(row.user_id),
      {
        title: "Challenge Check-in",
        body: `${reminders.length} challenge check-in(s) are pending today.`,
        url: "/#tab-home",
        tag: `challenge-${dayjs().format("YYYY-MM-DD")}-${row.user_id}`,
      },
      {
        type: "challenge_reminder",
        title: "Challenge Check-in",
        body: `${reminders.length} challenge check-in(s) are pending today.`,
      }
    );
    notifiedUsers += 1;
  }
  return `challenge_reminder_users=${notifiedUsers}`;
}

async function runModerationDigestJob(db) {
  const row = await db.get(
    `SELECT COUNT(*) AS count
     FROM moderation_alerts
     WHERE status = 'open'`
  );
  const openCount = Number(row?.count || 0);
  if (openCount <= 0) return "open_alerts=0";
  await sendPushToAdmins(
    db,
    {
      title: "Moderation Queue Update",
      body: `${openCount} open moderation alert(s) pending.`,
      url: "/#tab-mine",
      tag: `mod-digest-${dayjs().format("YYYY-MM-DD-HH")}`,
    },
    {
      type: "moderation_digest",
      title: "Moderation Queue Update",
      body: `${openCount} open moderation alert(s) pending.`,
    }
  );
  return `open_alerts=${openCount}`;
}

async function runDbMaintenanceJob(db) {
  await db.exec("PRAGMA optimize;");
  const row = await db.get("PRAGMA wal_checkpoint(PASSIVE);");
  const busy = Number(row?.busy || 0);
  const log = Number(row?.log || 0);
  const checkpointed = Number(row?.checkpointed || 0);
  return `wal_busy=${busy};wal_log=${log};wal_checkpointed=${checkpointed}`;
}

function startSchedulers() {
  if (!JOBS_ENABLED) return;
  cron.schedule("0 9 * * *", () => {
    runNamedJob("subscription_reminder_daily", runSubscriptionReminderJob).catch((error) => {
      console.error("[job] subscription_reminder_daily", error);
    });
  });
  cron.schedule("30 9 * * *", () => {
    runNamedJob("challenge_reminder_daily", runChallengeReminderJob).catch((error) => {
      console.error("[job] challenge_reminder_daily", error);
    });
  });
  cron.schedule("10 * * * *", () => {
    runNamedJob("moderation_digest_hourly", runModerationDigestJob).catch((error) => {
      console.error("[job] moderation_digest_hourly", error);
    });
  });
  cron.schedule("15 3 * * *", () => {
    runNamedJob("sqlite_maintenance_daily", runDbMaintenanceJob).catch((error) => {
      console.error("[job] sqlite_maintenance_daily", error);
    });
  });
}

app.use((err, _req, res, _next) => {
  if (err instanceof z.ZodError) {
    return res.status(400).json({
      error: "Invalid input",
      details: err.issues.map((x) => `${x.path.join(".")}: ${x.message}`),
    });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }
  if (String(err?.message || "").includes("CORS")) {
    return res.status(403).json({ error: "Origin not allowed" });
  }
  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
});

app.get("/{*any}", (_req, res) => {
  res.set("Cache-Control", "public, max-age=0");
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

const server = app.listen(PORT, LISTEN_HOST, () => {
  console.log(`EndSure server is running on http://${LISTEN_HOST}:${PORT}`);
  startSchedulers();
});
server.requestTimeout = HTTP_REQUEST_TIMEOUT_MS;
server.headersTimeout = Math.min(HTTP_HEADERS_TIMEOUT_MS, HTTP_REQUEST_TIMEOUT_MS);
server.keepAliveTimeout = HTTP_KEEP_ALIVE_TIMEOUT_MS;

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[shutdown] received ${signal}, closing server...`);
  server.close(async () => {
    try {
      await closeDb();
      console.log("[shutdown] server and db closed");
      process.exit(0);
    } catch (error) {
      console.error("[shutdown] close failed", error);
      process.exit(1);
    }
  });

  setTimeout(() => {
    console.error("[shutdown] force exit after timeout");
    process.exit(1);
  }, 10000).unref();
}

process.on("SIGINT", () => {
  shutdown("SIGINT").catch((error) => {
    console.error("[shutdown] SIGINT handler failed", error);
    process.exit(1);
  });
});
process.on("SIGTERM", () => {
  shutdown("SIGTERM").catch((error) => {
    console.error("[shutdown] SIGTERM handler failed", error);
    process.exit(1);
  });
});
process.on("unhandledRejection", (reason) => {
  console.error("[fatal] unhandledRejection", reason);
  shutdown("unhandledRejection").catch((error) => {
    console.error("[shutdown] unhandledRejection handler failed", error);
    process.exit(1);
  });
});
process.on("uncaughtException", (error) => {
  console.error("[fatal] uncaughtException", error);
  shutdown("uncaughtException").catch((shutdownError) => {
    console.error("[shutdown] uncaughtException handler failed", shutdownError);
    process.exit(1);
  });
});
