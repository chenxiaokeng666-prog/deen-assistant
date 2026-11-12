import { serve } from "@hono/node-server";
import { createDb } from "@deen/db";
import { warmIndex } from "@deen/ai";
import { createApp } from "./app.js";
import { createMailer } from "./mail.js";
import { startScheduler } from "./scheduler.js";

const { db } = createDb();
const app = createApp({ db });
// Load the retrieval index in the background so the first question is fast.
void warmIndex(db).catch((e) => console.error("index warm-up failed", e.message));
const port = Number(process.env.PORT ?? 4000);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" });
// Prayer/Hifz push reminders and the weekly email run in this process (each send is claimed once in sent_log).
startScheduler(db, createMailer());
console.log(`api listening on 127.0.0.1:${port}`);
