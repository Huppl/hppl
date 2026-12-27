import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

let passed = 0;
let failed = 0;

function record(ok, name, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    failed += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function readRel(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, "utf8");
}

function walkFiles(dirPath) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile() && CODE_EXTENSIONS.has(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Strips single-line (//) and block (/* *\/) JS/TS comments while preserving
 * string and template literal contents so comment mentions do not trigger false
 * positives while executable code is still scanned strictly.
 */
function stripJsComments(source) {
  let out = "";
  let i = 0;
  const len = source.length;
  let state = "code"; // "code" | "single" | "double" | "template" | "lineComment" | "blockComment"

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === "code") {
      if (ch === "/" && next === "/") {
        state = "lineComment";
        i += 2;
        continue;
      }
      if (ch === "/" && next === "*") {
        state = "blockComment";
        i += 2;
        continue;
      }
      if (ch === "'") state = "single";
      else if (ch === '"') state = "double";
      else if (ch === "`") state = "template";
      out += ch;
      i += 1;
      continue;
    }

    if (state === "lineComment") {
      if (ch === "\n") {
        state = "code";
        out += ch;
      }
      i += 1;
      continue;
    }

    if (state === "blockComment") {
      if (ch === "*" && next === "/") {
        state = "code";
        i += 2;
      } else {
        if (ch === "\n") out += "\n";
        i += 1;
      }
      continue;
    }

    // String / template states
    out += ch;
    if (ch === "\\" && i + 1 < len) {
      out += next;
      i += 2;
      continue;
    }
    if (
      (state === "single" && ch === "'") ||
      (state === "double" && ch === '"') ||
      (state === "template" && ch === "`")
    ) {
      state = "code";
    }
    i += 1;
  }

  return out;
}

function findMatchesInFiles(files, patterns, { stripComments = false } = {}) {
  const hits = [];
  for (const file of files) {
    const raw = fs.readFileSync(file, "utf8");
    const content = stripComments ? stripJsComments(raw) : raw;
    const rel = path.relative(ROOT, file).replace(/\\/g, "/");
    for (const pattern of patterns) {
      if (content.includes(pattern)) {
        hits.push(`${rel} contains "${pattern}"`);
      }
    }
  }
  return hits;
}

function extractFunctionBody(source, signatureNeedle) {
  const start = source.indexOf(signatureNeedle);
  if (start === -1) return null;
  const openBrace = source.indexOf("{", start);
  if (openBrace === -1) return null;

  let depth = 0;
  for (let i = openBrace; i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(openBrace, i + 1);
    }
  }
  return source.slice(openBrace);
}

const srcFiles = walkFiles(path.join(ROOT, "src"));
record(srcFiles.length > 0, "Source files discovered", `${srcFiles.length} files under src/`);

// 1. Forbidden dynamic HTML / code execution sinks in src/
const dangerousSinkHits = findMatchesInFiles(
  srcFiles,
  ["dangerouslySetInnerHTML", "eval(", "new Function("],
  { stripComments: true },
);
record(
  dangerousSinkHits.length === 0,
  "No dangerous XSS/eval sinks in src/",
  dangerousSinkHits.length === 0 ? "0 hits" : dangerousSinkHits.join("; "),
);

// 2. Forbidden secrets / admin email leaks in src/ and .env.production
const secretLeakHits = [
  ...findMatchesInFiles(srcFiles, ["NEXT_PUBLIC_ADMIN_EMAIL"], { stripComments: true }),
  ...findMatchesInFiles(srcFiles, ["service_role", "hupplegend2"], { stripComments: false }),
];
const envProd = readRel(".env.production");
if (envProd === null) {
  secretLeakHits.push(".env.production is missing");
} else {
  for (const forbidden of ["NEXT_PUBLIC_ADMIN_EMAIL", "service_role", "hupplegend2"]) {
    if (envProd.includes(forbidden)) {
      secretLeakHits.push(`.env.production contains "${forbidden}"`);
    }
  }
}
record(
  secretLeakHits.length === 0,
  "No admin email or service_role leaks in src/ and .env.production",
  secretLeakHits.length === 0 ? "0 hits" : secretLeakHits.join("; "),
);

// 3. Security headers in next.config.ts
const nextConfig = readRel("next.config.ts") ?? "";
const requiredNextConfigTokens = [
  "poweredByHeader: false",
  "Content-Security-Policy",
  "Strict-Transport-Security",
  "X-Frame-Options",
  "X-Content-Type-Options",
  "Referrer-Policy",
  "Permissions-Policy",
];
const missingNextConfig = requiredNextConfigTokens.filter((token) => !nextConfig.includes(token));
record(
  missingNextConfig.length === 0,
  "next.config.ts enforces security headers and disables X-Powered-By",
  missingNextConfig.length === 0 ? "all headers present" : `missing: ${missingNextConfig.join(", ")}`,
);

// 4. robots.ts disallows /admin
const robots = readRel("src/app/robots.ts") ?? "";
record(
  robots.includes("disallow") && robots.includes('"/admin"'),
  "src/app/robots.ts disallows /admin",
  robots ? "verified" : "file missing",
);

// 5. supabase.ts auth verification and upload validation
const supabaseLib = readRel("src/lib/supabase.ts") ?? "";
const getUserBody = extractFunctionBody(supabaseLib, "export async function sbGetAuthenticatedUser");
const isAuthBody = extractFunctionBody(supabaseLib, "export async function sbIsAuthenticated");
const authUsesGetUser =
  Boolean(getUserBody && getUserBody.includes("getUser(")) &&
  Boolean(isAuthBody && (isAuthBody.includes("getUser(") || isAuthBody.includes("sbGetAuthenticatedUser(")));
const callsValidateUpload = supabaseLib.includes("validateUploadFile(");
record(
  authUsesGetUser && callsValidateUpload,
  "src/lib/supabase.ts verifies auth via getUser() and validates uploads",
  !authUsesGetUser
    ? "missing getUser() verification in sbGetAuthenticatedUser/sbIsAuthenticated"
    : !callsValidateUpload
      ? "missing validateUploadFile() call"
      : "verified",
);

// 6. API route guards
const loginRoute = readRel("src/app/api/admin/login/route.ts") ?? "";
const securityCheckRoute = readRel("src/app/api/admin/security-check/route.ts") ?? "";
const adminAnalyticsRoute = readRel("src/app/api/admin/analytics/route.ts") ?? "";
const collectAnalyticsRoute = readRel("src/app/api/analytics/collect/route.ts") ?? "";
const loginGuarded =
  loginRoute.includes("verifySameOrigin(") && loginRoute.includes("checkLoginRateLimit(");
const checkGuarded = securityCheckRoute.includes("verifySupabaseBearerToken(");
const analyticsAdminGuarded =
  adminAnalyticsRoute.includes("verifySupabaseBearerToken(") &&
  adminAnalyticsRoute.includes("verifySameOrigin(");
const analyticsCollectGuarded = collectAnalyticsRoute.includes("verifySameOrigin(");
record(
  loginGuarded && checkGuarded && analyticsAdminGuarded && analyticsCollectGuarded,
  "Admin & analytics API routes enforce origin, rate-limit, and Bearer JWT checks",
  !loginGuarded
    ? "login route missing verifySameOrigin or checkLoginRateLimit"
    : !checkGuarded
      ? "security-check route missing verifySupabaseBearerToken"
      : !analyticsAdminGuarded
        ? "admin analytics route missing Bearer JWT or origin check"
        : !analyticsCollectGuarded
          ? "analytics collect route missing verifySameOrigin"
          : "verified",
);

// 7. Kubernetes deployment hardening
const deployment = readRel("k8s/helm/hppl/templates/deployment.yaml") ?? "";
const k8sHardened =
  deployment.includes("runAsNonRoot: true") &&
  deployment.includes("allowPrivilegeEscalation: false");
record(
  k8sHardened,
  "K8s deployment sets runAsNonRoot and allowPrivilegeEscalation: false",
  k8sHardened ? "verified" : "missing required securityContext fields",
);

console.log(`\nSecurity check summary: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
