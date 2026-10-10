import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const profilesTable = pgTable(
  "meeti_profiles",
  {
    id: serial("id").primaryKey(),
    clerkUserId: text("clerk_user_id").notNull().unique(),
    email: text("email").notNull().unique(),
    role: text("role", { enum: ["client", "technician", "admin"] })
      .notNull()
      .default("client"),
    fullName: text("full_name").notNull(),
    phone: text("phone"),
    customerType: text("customer_type", { enum: ["individual", "company"] }),
    companyName: text("company_name"),
    document: text("document").unique(),
    professionalBio: text("professional_bio"),
    serviceRegion: text("service_region"),
    modalities: text("modalities").array().notNull().default([]),
    available: boolean("available").notNull().default(true),
    status: text("status", { enum: ["active", "suspended", "blocked"] })
      .notNull()
      .default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("meeti_profiles_role_idx").on(table.role)],
);

export const categoriesTable = pgTable("meeti_categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const technicianCategoriesTable = pgTable(
  "meeti_technician_categories",
  {
    technicianId: integer("technician_id")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categoriesTable.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.technicianId, table.categoryId] }),
    index("meeti_technician_categories_category_idx").on(table.categoryId),
  ],
);

export const clientCategoriesTable = pgTable(
  "meeti_client_categories",
  {
    clientId: integer("client_id")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categoriesTable.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.clientId, table.categoryId] }),
    index("meeti_client_categories_category_idx").on(table.categoryId),
  ],
);

export const ticketsTable = pgTable(
  "meeti_tickets",
  {
    id: serial("id").primaryKey(),
    clientId: integer("client_id")
      .notNull()
      .references(() => profilesTable.id),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categoriesTable.id),
    title: text("title").notNull(),
    description: text("description").notNull(),
    urgency: text("urgency", {
      enum: ["low", "medium", "high", "critical"],
    }).notNull(),
    modality: text("modality", { enum: ["remote", "onsite"] }).notNull(),
    companyUnit: text("company_unit"),
    serviceAddress: text("service_address"),
    status: text("status", {
      enum: [
        "open",
        "awaiting_choice",
        "accepted",
        "in_service",
        "completed",
        "cancelled",
      ],
    })
      .notNull()
      .default("open"),
    cancelReason: text("cancel_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("meeti_tickets_client_created_idx").on(table.clientId, table.createdAt),
    index("meeti_tickets_status_idx").on(table.status),
    index("meeti_tickets_category_status_idx").on(
      table.categoryId,
      table.status,
    ),
  ],
);

export const proposalsTable = pgTable(
  "meeti_proposals",
  {
    id: serial("id").primaryKey(),
    ticketId: integer("ticket_id")
      .notNull()
      .references(() => ticketsTable.id, { onDelete: "cascade" }),
    technicianId: integer("technician_id")
      .notNull()
      .references(() => profilesTable.id),
    amountCents: integer("amount_cents").notNull(),
    description: text("description").notNull(),
    modality: text("modality", { enum: ["remote", "onsite"] }).notNull(),
    arrivalEstimate: text("arrival_estimate").notNull(),
    durationEstimate: text("duration_estimate"),
    additionalCostsCents: integer("additional_costs_cents")
      .notNull()
      .default(0),
    validityDays: integer("validity_days"),
    conditions: text("conditions"),
    status: text("status", {
      enum: ["pending", "accepted", "declined", "withdrawn", "expired"],
    })
      .notNull()
      .default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("meeti_proposals_ticket_technician_uq").on(
      table.ticketId,
      table.technicianId,
    ),
    index("meeti_proposals_technician_status_idx").on(
      table.technicianId,
      table.status,
    ),
    index("meeti_proposals_ticket_status_idx").on(
      table.ticketId,
      table.status,
    ),
  ],
);

export const servicesTable = pgTable(
  "meeti_services",
  {
    id: serial("id").primaryKey(),
    ticketId: integer("ticket_id")
      .notNull()
      .unique()
      .references(() => ticketsTable.id),
    proposalId: integer("proposal_id")
      .notNull()
      .unique()
      .references(() => proposalsTable.id),
    clientId: integer("client_id")
      .notNull()
      .references(() => profilesTable.id),
    technicianId: integer("technician_id")
      .notNull()
      .references(() => profilesTable.id),
    amountCents: integer("amount_cents").notNull(),
    status: text("status", {
      enum: ["accepted", "in_service", "completed", "cancelled"],
    })
      .notNull()
      .default("accepted"),
    diagnosis: text("diagnosis"),
    procedures: text("procedures"),
    solution: text("solution"),
    finalNotes: text("final_notes"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("meeti_services_client_status_idx").on(table.clientId, table.status),
    index("meeti_services_technician_status_idx").on(
      table.technicianId,
      table.status,
    ),
  ],
);

export const ticketEventsTable = pgTable(
  "meeti_ticket_events",
  {
    id: serial("id").primaryKey(),
    ticketId: integer("ticket_id")
      .notNull()
      .references(() => ticketsTable.id, { onDelete: "cascade" }),
    actorId: integer("actor_id").references(() => profilesTable.id),
    eventType: text("event_type").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    detail: text("detail"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("meeti_ticket_events_ticket_idx").on(table.ticketId)],
);

export const reviewsTable = pgTable(
  "meeti_reviews",
  {
    id: serial("id").primaryKey(),
    serviceId: integer("service_id")
      .notNull()
      .unique()
      .references(() => servicesTable.id),
    clientId: integer("client_id")
      .notNull()
      .references(() => profilesTable.id),
    technicianId: integer("technician_id")
      .notNull()
      .references(() => profilesTable.id),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("meeti_reviews_technician_idx").on(table.technicianId)],
);

export const notificationsTable = pgTable(
  "meeti_notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    ticketId: integer("ticket_id").references(() => ticketsTable.id, {
      onDelete: "set null",
    }),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("meeti_notifications_user_created_idx").on(
      table.userId,
      table.createdAt,
    ),
  ],
);

export const ticketAttachmentsTable = pgTable(
  "meeti_ticket_attachments",
  {
    id: serial("id").primaryKey(),
    ticketId: integer("ticket_id")
      .notNull()
      .references(() => ticketsTable.id, { onDelete: "cascade" }),
    uploadedBy: integer("uploaded_by")
      .notNull()
      .references(() => profilesTable.id),
    objectPath: text("object_path").notNull().unique(),
    originalName: text("original_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("meeti_attachments_ticket_idx").on(table.ticketId)],
);

export const pendingUploadsTable = pgTable(
  "meeti_pending_uploads",
  {
    objectPath: text("object_path").primaryKey(),
    uploadedBy: integer("uploaded_by")
      .notNull()
      .references(() => profilesTable.id, { onDelete: "cascade" }),
    originalName: text("original_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }),
  },
  (table) => [index("meeti_pending_uploads_user_idx").on(table.uploadedBy)],
);

export const adminAuditLogsTable = pgTable("meeti_admin_audit_logs", {
  id: serial("id").primaryKey(),
  adminId: integer("admin_id")
    .notNull()
    .references(() => profilesTable.id),
  action: text("action").notNull(),
  targetUserId: integer("target_user_id").references(() => profilesTable.id),
  detail: text("detail"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
