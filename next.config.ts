import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

// Security headers on every response (TRD section 14). A full Content
// Security Policy is left for later: Turnstile, Sentry, Supabase, map tiles,
// and the theme script all need entries, so it should start in report-only.
const SECURITY_HEADERS = [
  // Browsers must use the declared content type, never guess one.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Other sites only see our origin, never full paths with ids.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // No other site may put Trybe in a frame (clickjacking). Both headers, for
  // old and new browsers.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  // HTTPS only for two years. Browsers ignore it on plain http (localhost).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Photo inputs open the camera app, which needs no permission here. Exact
  // location is never used (AGENTS.md: city only).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // E2E and performance tests build into their own folder (.next-test), so
  // they never touch the .next folder a running `pnpm dev` is using.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    // Photos from our Supabase Storage bucket only. The host comes from
    // NEXT_PUBLIC_SUPABASE_URL, never hard-coded, so a new project or
    // domain only means changing that value.
    remotePatterns: process.env.NEXT_PUBLIC_SUPABASE_URL
      ? [new URL("/storage/v1/object/public/photos/**", process.env.NEXT_PUBLIC_SUPABASE_URL)]
      : [],
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Set by the Next.js security upgrade (16.4.2 to 16.4.6, 2026-11-17).
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Source maps upload to Sentry only when SENTRY_AUTH_TOKEN is set (Vercel builds).
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
});
