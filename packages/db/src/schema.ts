import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, primaryKey, real, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

// ---- Auth (Better Auth core tables) ----
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
});
export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at"),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ---- Profile / preferences ----
export const profile = pgTable("profile", {
  userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  locale: text("locale").notNull().default("en"),
  madhhab: text("madhhab").notNull().default("none"),
  latitude: real("latitude"),
  longitude: real("longitude"),
  calcMethod: text("calc_method").notNull().default("MuslimWorldLeague"),
  reciter: text("reciter").notNull().default("ar.alafasy"),
  emailDigest: boolean("email_digest").notNull().default(false), // opt-in weekly email
  placeName: text("place_name"), // human-readable location (from geocoding) shown next to the saved coordinates
  // Carried over from the legacy (Laravel) system
  role: text("role").notNull().default("user"), // user | admin | super-admin
  isActive: boolean("is_active").notNull().default(true),
  gender: text("gender"),
  address: text("address"),
  phone: text("phone"),
  legacyId: integer("legacy_id").unique(),
});

/** Raw Agent Zero chat dumps, linked to a user via Laravel's context_<id> cache key. Kept verbatim for fidelity. */
export const legacyAgentChat = pgTable("legacy_agent_chat", {
  id: text("id").primaryKey(), // Agent Zero context uuid
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  data: jsonb("data").notNull(),
  importedAt: timestamp("imported_at").notNull().defaultNow(),
});

// ---- Corpus (verbatim scripture, with provenance) ----
export const source = pgTable("source", {
  id: text("id").primaryKey(), // e.g. "quran-uthmani", "bn.bengali", "hadith-bukhari"
  kind: text("kind").notNull(), // quran | translation | tafsir | hadith
  language: text("language").notNull(),
  title: text("title").notNull(),
  provenance: text("provenance").notNull(), // origin URL / license note
  importedAt: timestamp("imported_at").notNull().defaultNow(),
});

export const passage = pgTable(
  "passage",
  {
    id: serial("id").primaryKey(),
    sourceId: text("source_id").notNull().references(() => source.id, { onDelete: "cascade" }),
    ref: text("ref").notNull(), // "quran:2:255" | "hadith:bukhari:1"
    surah: integer("surah"),
    ayah: integer("ayah"),
    collection: text("collection"),
    number: text("number"),
    grade: text("grade"),
    text: text("text").notNull(),
    embedding: real("embedding").array(),
  },
  (t) => [
    uniqueIndex("passage_source_ref").on(t.sourceId, t.ref),
    index("passage_ref_idx").on(t.ref),
    index("passage_fts_idx").using("gin", sql`to_tsvector('simple', ${t.text})`),
    index("passage_trgm_idx").using("gin", sql`${t.text} gin_trgm_ops`),
  ],
);

// ---- Chat ----
export const chat = pgTable("chat", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("New chat"),
  /** Set when the owner shares a read-only link; clearing it revokes the link. */
  shareToken: text("share_token").unique(),
  sharedAt: timestamp("shared_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
export const message = pgTable("message", {
  id: serial("id").primaryKey(),
  chatId: text("chat_id").notNull().references(() => chat.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  citations: jsonb("citations").$type<string[]>().notNull().default([]),
  followups: jsonb("followups").$type<string[]>().notNull().default([]),
  /** Recitations played in this answer (surah or single verse): {kind, surah, ayah?, title, reciter, url} */
  audio: jsonb("audio").$type<{ kind: "surah" | "ayah"; surah: number; ayah?: number; title: string; reciter: string; url: string }[]>().notNull().default([]),
  // Per-answer telemetry (assistant messages): model, tokens, latency, how the sources were retrieved
  model: text("model"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  latencyMs: integer("latency_ms"),
  firstTokenMs: integer("first_token_ms"),
  toolCalls: integer("tool_calls"),
  retrieval: text("retrieval"),
  /** Set when the user regenerated: the answer is hidden from the conversation but kept (feedback, usage, review). */
  supersededAt: timestamp("superseded_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Thumbs up/down (+ optional reason) per answer, one per user. */
export const feedback = pgTable("feedback", {
  id: serial("id").primaryKey(),
  messageId: integer("message_id").notNull().references(() => message.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(), // 1 | -1
  reason: text("reason"),
  // Admin triage of thumbs-down reports
  status: text("status").notNull().default("open"), // open | resolved | dismissed
  adminNote: text("admin_note"),
  resolvedAt: timestamp("resolved_at"),
  resolvedBy: text("resolved_by"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("feedback_message_user").on(t.messageId, t.userId)]);

// ---- Personal features ----
export const bookmark = pgTable("bookmark", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  ref: text("ref").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.ref] })]);

export const hifzCard = pgTable("hifz_card", {
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  surah: integer("surah").notNull(),
  ayah: integer("ayah").notNull(),
  ease: real("ease").notNull().default(2.5),
  intervalDays: integer("interval_days").notNull().default(0),
  repetitions: integer("repetitions").notNull().default(0),
  dueAt: timestamp("due_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.surah, t.ayah] })]);

export const dhikrLog = pgTable("dhikr_log", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  day: text("day").notNull(), // YYYY-MM-DD
  item: text("item").notNull(),
  count: integer("count").notNull().default(0),
}, (t) => [uniqueIndex("dhikr_unique").on(t.userId, t.day, t.item)]);

/** Runtime settings editable from the admin console (limits, maintenance banner, sign-up switch). */
export const setting = pgTable("setting", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
  updatedBy: text("updated_by"),
});

/** Who did what in the admin console (viewing a user's chat, changing roles, deleting accounts, ...). */
export const adminAudit = pgTable("admin_audit", {
  id: serial("id").primaryKey(),
  adminId: text("admin_id").notNull(),
  action: text("action").notNull(),
  targetType: text("target_type"),
  targetId: text("target_id"),
  detail: jsonb("detail").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("admin_audit_created").on(t.createdAt)]);

/** First-party product events (no third-party trackers). `visitor` is a random id kept in the browser, or a daily-salted hash of the IP. */
export const event = pgTable("event", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  visitor: text("visitor"),
  userId: text("user_id"),
  meta: jsonb("meta").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [index("event_name_created").on(t.name, t.createdAt)]);

/** Web Push subscriptions (one per browser) and what the owner wants to be reminded about. */
export const pushSubscription = pgTable("push_subscription", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  prefs: jsonb("prefs").$type<{ prayer: boolean; hifz: boolean }>().notNull().default({ prayer: true, hifz: true }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

/** Dedupe for scheduled sends (reminders, digests): one row per user/day/kind. */
export const sentLog = pgTable("sent_log", {
  key: text("key").primaryKey(),
  sentAt: timestamp("sent_at").notNull().defaultNow(),
});

/** Verified answers to frequently repeated questions, served instantly. Purgeable from the admin console. */
export const answerCache = pgTable("answer_cache", {
  key: text("key").primaryKey(), // sha256 of locale|madhhab|normalized question
  question: text("question").notNull(),
  locale: text("locale").notNull(),
  madhhab: text("madhhab").notNull(),
  answer: text("answer").notNull(),
  followups: jsonb("followups").$type<string[]>().notNull().default([]),
  citations: jsonb("citations").$type<string[]>().notNull().default([]),
  hits: integer("hits").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  lastHitAt: timestamp("last_hit_at"),
});
