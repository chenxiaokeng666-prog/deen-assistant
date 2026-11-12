/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  async redirects() { return [{ source: "/login", destination: "/auth/login", permanent: true }, { source: "/register", destination: "/auth/register", permanent: true }]; },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ] }, { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
  },
};
