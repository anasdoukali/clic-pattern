import { relations } from "drizzle-orm";
import { integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const templates = pgTable("templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  structure: jsonb("structure").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  templateId: uuid("template_id").references(() => templates.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  status: text("status").notNull().default("Processing"),
  instructions: text("instructions").notNull(),
  templateName: text("template_name").notNull(),
  imageNames: jsonb("image_names").$type<string[]>().notNull().default([]),
  extractedData: jsonb("extracted_data").$type<Record<string, unknown>>().notNull().default({}),
  pdfContent: text("pdf_content").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const revisions = pgTable("revisions", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  cycle: integer("cycle").notNull(),
  comment: text("comment").notNull(),
  summary: text("summary").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  projects: many(projects),
  templates: many(templates),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, { fields: [projects.userId], references: [users.id] }),
  template: one(templates, { fields: [projects.templateId], references: [templates.id] }),
  revisions: many(revisions),
}));

export const revisionsRelations = relations(revisions, ({ one }) => ({
  project: one(projects, { fields: [revisions.projectId], references: [projects.id] }),
}));

export type ProjectStatus = "Processing" | "Completed" | "Needs Revision";
