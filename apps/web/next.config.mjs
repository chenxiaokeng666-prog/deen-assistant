/** @type {import('next').NextConfig} */
// Partial CSP: blocks clickjacking, <base>/<object> abuse and form hijacking without restricting scripts
// (AdSense and Google Sign-In need broad script-src; a nonce-based script policy is a follow-up).
const csp = ["frame-ancestors 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'", "upgrade-insecure-requests"].join("; ");

export default {
  // infra/deploy.sh builds into a separate folder (NEXT_DIST_DIR) so a failed build never touches the live one
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  async redirects() { return [{ source: "/login", destination: "/auth/login", permanent: true }, { source: "/register", destination: "/auth/register", permanent: true }, { source: "/history", destination: "/", permanent: false }]; },
  async headers() {
    return [
      { source: "/(.*)", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: csp },
        { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self), payment=(), usb=()" },
      ] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};
