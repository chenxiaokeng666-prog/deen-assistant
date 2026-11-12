// pm2 apps for Deen Assistant v2. Secrets are loaded from .env.production via node --env-file (never inline).
const root = __dirname + "/..";
module.exports = {
  apps: [
    {
      name: "deen-v2-api",
      cwd: root + "/apps/api",
      script: "dist/index.js",
      node_args: "--env-file=" + root + "/.env.production",
      max_memory_restart: "700M",
      autorestart: true,
    },
    {
      name: "deen-v2-web",
      cwd: root + "/apps/web",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000 -H 127.0.0.1",
      node_args: "--env-file=" + root + "/.env.production",
      max_memory_restart: "600M",
      autorestart: true,
    },
  ],
};
