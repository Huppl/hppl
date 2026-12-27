import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

// `upgrade-insecure-requests` is intentionally omitted here so local HTTP
// verification (`npm run start` on http://127.0.0.1:3000) loads subresources
// cleanly. In production, Traefik enforces HTTP -> HTTPS redirects cluster-wide
// and Strict-Transport-Security upgrades returning browsers.
const cspDirectives = [
  "default-src 'self'",
  isProduction
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
];

const contentSecurityPolicy = cspDirectives.join("; ");

const globalSecurityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  {
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin",
  },
  {
    key: "Cross-Origin-Resource-Policy",
    value: "same-origin",
  },
  {
    key: "X-DNS-Prefetch-Control",
    value: "off",
  },
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy,
  },
];

const adminSecurityHeaders = [
  {
    key: "X-Robots-Tag",
    value: "noindex, nofollow, noarchive, nosnippet",
  },
  {
    key: "Cache-Control",
    value: "no-store, no-cache, must-revalidate, private",
  },
];

const apiSecurityHeaders = [
  {
    key: "X-Robots-Tag",
    value: "noindex, nofollow",
  },
  {
    key: "Cache-Control",
    value: "no-store, no-cache, must-revalidate, private",
  },
];

const nextConfig: NextConfig = {
  // Emit a self-contained server bundle for the Docker runtime stage.
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: globalSecurityHeaders,
      },
      {
        source: "/admin",
        headers: adminSecurityHeaders,
      },
      {
        source: "/admin/:path*",
        headers: adminSecurityHeaders,
      },
      {
        source: "/api/:path*",
        headers: apiSecurityHeaders,
      },
    ];
  },
};

export default nextConfig;
