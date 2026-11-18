import { sql } from "drizzle-orm";
import { bigserial, boolean, customType, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { Area } from "../geo/types";
import type { Section, Settings } from "../settings";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    /** when the current email address was confirmed through a link; null until then */
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    /** small per-user choices such as the preferred satellite imagery ({ imagery?: string }) */
    preferences: jsonb("preferences").$type<{ imagery?: string }>().notNull().default({}),
    /** optional answer at sign-up to "How did you first hear about TOPOLUMA?" (src/lib/attribution.ts); null when skipped */
    signupSource: text("signup_source"),
    /** the short free text when the answer is "Other"; null otherwise */
    signupSourceOther: text("signup_source_other"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export const sessions = pgTable(
  "sessions",
  {
    /** sha-256 of the cookie token */
    id: text("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    userAgent: text("user_agent"),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    area: jsonb("area").$type<Area>().notNull(),
    areaKm2: doublePrecision("area_km2").notNull(),
    settings: jsonb("settings").$type<Settings>().notNull(),
    sections: jsonb("sections").$type<Section[]>().notNull().default([]),
    placeName: text("place_name"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    lastExportAt: timestamp("last_export_at", { withTimezone: true }),
  },
  (t) => [index("projects_user_updated_idx").on(t.userId, t.updatedAt)],
);

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "bytea",
  // postgres.js recognises Buffers as bytea; PGlite takes any Uint8Array
  toDriver: (v) => (typeof Buffer !== "undefined" ? Buffer.from(v.buffer, v.byteOffset, v.byteLength) : v),
  fromDriver: (v) => (v instanceof Uint8Array ? v : new Uint8Array(v as ArrayBufferLike)),
});

/**
 * Files imported into a project (DXF, GeoJSON, KML, shapefile zip, plan images), gzip-compressed as
 * uploaded. With object storage (R2) configured the bytes live in the bucket under `objectKey` and
 * this row keeps only the metadata; older rows keep their bytes in `data` (also after they were
 * copied to the bucket, until that copy is removed on purpose).
 */
export const projectFiles = pgTable(
  "project_files",
  {
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    /** the import's id in the project settings */
    id: text("id").notNull(),
    name: text("name").notNull(),
    /** bytes before and after compression */
    size: integer("size").notNull(),
    stored: integer("stored").notNull(),
    /** the compressed bytes when kept in the database; null for files that live only in object storage */
    data: bytea("data"),
    /** where the file is read from: "db" (the data column) or "r2" (objectKey in the bucket) */
    storage: text("storage").$type<"db" | "r2">().notNull().default("db"),
    objectKey: text("object_key"),
    /** SHA-256 (hex) of the stored, compressed bytes */
    sha256: text("sha256"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.id] })],
);

/**
 * Uploads to object storage that the browser has started but not finished. The finished file only
 * replaces the project's file once the object has been checked; stale entries are cleaned up.
 */
export const fileUploads = pgTable(
  "file_uploads",
  {
    id: text("id").primaryKey(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    fileId: text("file_id").notNull(),
    name: text("name").notNull(),
    size: integer("size").notNull(),
    stored: integer("stored").notNull(),
    sha256: text("sha256").notNull(),
    objectKey: text("object_key").notNull(),
    /** the multipart upload id; null for a single PUT */
    uploadId: text("upload_id"),
    partSize: integer("part_size").notNull(),
    parts: integer("parts").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("file_uploads_project_file_idx").on(t.projectId, t.fileId), index("file_uploads_expires_idx").on(t.expiresAt)],
);

export const exportsLog = pgTable(
  "exports",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    formats: text("formats").array().notNull(),
    fileName: text("file_name").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("exports_user_idx").on(t.userId, t.createdAt)],
);

/**
 * Exports a user chose to keep (Save), stored in object storage (R2) under objectKey; this row
 * holds only their metadata. Kept until the user deletes them; when the linked project is
 * deleted the file stays, unlinked (project_id becomes null).
 */
export const savedExports = pgTable(
  "saved_exports",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    /** display name (editable); fileName is the name the file downloads with */
    name: text("name").notNull(),
    fileName: text("file_name").notNull(),
    /** where it was made: site, section, sun, analysis, plan */
    kind: text("kind").notNull(),
    /** formats inside (one, or several for a ZIP), as in the export log */
    formats: text("formats").array().notNull(),
    /** the file's own type: dxf, pdf, zip, ... */
    ext: text("ext").notNull(),
    mime: text("mime").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    objectKey: text("object_key").notNull(),
    /** short facts shown with the file (area, scale, coordinate system) */
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("saved_exports_user_idx").on(t.userId, t.createdAt), index("saved_exports_project_idx").on(t.projectId)],
);

/** Saves the browser has started uploading but not finished; cleaned up when they expire. */
export const exportUploads = pgTable(
  "export_uploads",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    fileName: text("file_name").notNull(),
    kind: text("kind").notNull(),
    formats: text("formats").array().notNull(),
    ext: text("ext").notNull(),
    mime: text("mime").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    objectKey: text("object_key").notNull(),
    uploadId: text("upload_id"),
    partSize: integer("part_size").notNull(),
    parts: integer("parts").notNull(),
    note: text("note"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("export_uploads_user_idx").on(t.userId), index("export_uploads_expires_idx").on(t.expiresAt)],
);

export const authAttempts = pgTable(
  "auth_attempts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    kind: text("kind").notNull(),
    key: text("key").notNull(),
    success: boolean("success").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_attempts_key_idx").on(t.kind, t.key, t.createdAt)],
);

/** Single-use links sent by email: password reset, email verification and confirming a new address. Only the SHA-256 of the token is stored. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"reset" | "verify" | "email-change">().notNull(),
    /** the address the link was sent to; a verification only counts for this address */
    email: text("email").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_tokens_user_idx").on(t.userId, t.kind)],
);

/** A user's plan as last reported by the payment provider. No row means the free plan. */
export const subscriptions = pgTable("subscriptions", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  plan: text("plan").notNull(),
  /** active, trialing, past_due, canceled, paused, incomplete */
  status: text("status").notNull(),
  provider: text("provider").notNull(),
  providerCustomerId: text("provider_customer_id"),
  providerSubscriptionId: text("provider_subscription_id"),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("subscriptions_provider_sub_idx").on(t.provider, t.providerSubscriptionId)]);

/** Webhook events already handled, so a repeated delivery is not applied twice. */
export const billingEvents = pgTable("billing_events", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  type: text("type").notNull(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Read-only links to a frozen copy of chosen massing scenarios (see lib/server/shares.ts). The link
 * carries a random token; only its SHA-256 is stored. The snapshot holds nothing but what the owner
 * chose to show: no project id, no account details, no files.
 */
export const shareLinks = pgTable(
  "share_links",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    /** SHA-256 (hex) of the token in the link */
    tokenHash: text("token_hash").notNull(),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** the last characters of the token, so the owner can tell links apart */
    hint: text("hint").notNull(),
    title: text("title").notNull(),
    /** what the link shows, as it was when the link was made (lib/massing/share.ts) */
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    views: integer("views").notNull().default(0),
    lastViewedAt: timestamp("last_viewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("share_links_token_idx").on(t.tokenHash), index("share_links_project_idx").on(t.projectId, t.createdAt)],
);

export const osmCache = pgTable("osm_cache", {
  key: text("key").primaryKey(),
  data: jsonb("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type ExportLog = typeof exportsLog.$inferSelect;
