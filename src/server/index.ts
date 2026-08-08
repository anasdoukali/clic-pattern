import "dotenv/config";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { URL } from "node:url";
import { and, desc, eq, ilike, max, sql } from "drizzle-orm";
import { db } from "../db";
import { projects, revisions, users } from "../db/schema";
import { generateBlankPdfFromApi } from "../lib/blank-pdf-api";
import { revisePdfWithClaude } from "../lib/claude";
import { composePdfNarrative } from "../lib/clic-ai";
import { createBlankPdfBuffer } from "../lib/pdf";

const port = Number(process.env.PORT ?? 3001);

type JsonValue = Record<string, unknown> | Array<unknown>;

function sendJson(response: ServerResponse, body: JsonValue, status = 200) {
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  });
  response.end(JSON.stringify(body));
}

function sendPdf(response: ServerResponse, buffer: Buffer, filename: string, provider: string, disposition = "inline") {
  response.writeHead(200, {
    "Content-Type": "application/pdf",
    "Content-Disposition": `${disposition}; filename="${filename}"`,
    "Cache-Control": "no-store",
    "X-PDF-Provider": provider,
    "Access-Control-Allow-Origin": "*",
  });
  response.end(buffer);
}

function notFound(response: ServerResponse) {
  sendJson(response, { error: "Not found." }, 404);
}

async function readJson<T>(request: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  if (!chunks.length) return {} as T;
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
}

function getProjectId(pathname: string, suffix = "") {
  const pattern = suffix ? new RegExp(`^/api/projects/([^/]+)/${suffix}$`) : /^\/api\/projects\/([^/]+)$/;
  return pathname.match(pattern)?.[1];
}

function slugifyPdfName(title: string) {
  return `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "clic-pattern-report"}.pdf`;
}

async function handleAuth(request: IncomingMessage, response: ServerResponse) {
  if (request.method !== "POST") return notFound(response);

  const body = await readJson<{ name?: string; email?: string }>(request);
  const email = body.email?.trim().toLowerCase();
  const name = body.name?.trim() || email?.split("@")[0] || "Pattern Lead";

  if (!email || !email.includes("@")) {
    return sendJson(response, { error: "A valid email is required." }, 400);
  }

  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing[0]) return sendJson(response, { user: existing[0] });

  const created = await db.insert(users).values({ name, email }).returning();
  return sendJson(response, { user: created[0] }, 201);
}

async function handleProjects(request: IncomingMessage, response: ServerResponse, url: URL) {
  if (request.method === "GET") {
    const userId = url.searchParams.get("userId");
    const search = url.searchParams.get("search")?.trim();

    if (!userId) {
      return sendJson(response, { error: "userId is required." }, 400);
    }

    const where = search
      ? and(eq(projects.userId, userId), ilike(projects.title, `%${search}%`))
      : eq(projects.userId, userId);

    const rows = await db.select().from(projects).where(where).orderBy(desc(projects.updatedAt));
    return sendJson(response, { projects: rows });
  }

  if (request.method === "POST") {
    const body = await readJson<{
      userId?: string;
      title?: string;
      instructions?: string;
      templateName?: string;
      imageNames?: string[];
    }>(request);

    if (!body.userId || !body.title || !body.instructions || !body.templateName) {
      return sendJson(response, { error: "Project title, instructions, template, and user are required." }, 400);
    }

    if (!body.imageNames || body.imageNames.length < 4) {
      return sendJson(response, { error: "Upload at least 4 image references." }, 400);
    }

    const pdfContent = composePdfNarrative({
      title: body.title,
      instructions: body.instructions,
      imageNames: body.imageNames,
      templateName: body.templateName,
    });

    const inserted = await db
      .insert(projects)
      .values({
        userId: body.userId,
        title: body.title,
        instructions: body.instructions,
        templateName: body.templateName,
        imageNames: body.imageNames,
        status: "Completed",
        extractedData: {
          aiModel: process.env.OPENAI_API_KEY ? "External AI ready" : "CLIC Pattern local AI simulator",
          generatedAt: new Date().toISOString(),
          revisionCycles: 0,
        },
        pdfContent,
        updatedAt: new Date(),
      })
      .returning();

    return sendJson(response, { project: inserted[0] }, 201);
  }

  return notFound(response);
}

async function handleProject(request: IncomingMessage, response: ServerResponse, id: string) {
  if (request.method === "GET") {
    const projectRows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
    if (!projectRows[0]) return sendJson(response, { error: "Project not found." }, 404);

    const revisionRows = await db
      .select()
      .from(revisions)
      .where(eq(revisions.projectId, id))
      .orderBy(revisions.cycle);

    return sendJson(response, { project: projectRows[0], revisions: revisionRows });
  }

  if (request.method === "DELETE") {
    await db.delete(projects).where(eq(projects.id, id));
    return sendJson(response, { ok: true });
  }

  if (request.method === "PATCH") {
    const body = await readJson<{ action?: "duplicate" | "status"; status?: string }>(request);
    const originalRows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
    const original = originalRows[0];

    if (!original) return sendJson(response, { error: "Project not found." }, 404);

    if (body.action === "duplicate") {
      const duplicated = await db
        .insert(projects)
        .values({
          userId: original.userId,
          templateId: original.templateId,
          title: `${original.title} - Copy`,
          status: "Needs Revision",
          instructions: original.instructions,
          templateName: original.templateName,
          imageNames: original.imageNames,
          extractedData: { ...original.extractedData, duplicatedFrom: original.id },
          pdfContent: original.pdfContent,
          updatedAt: new Date(),
        })
        .returning();

      return sendJson(response, { project: duplicated[0] });
    }

    if (body.action === "status" && body.status) {
      const updated = await db
        .update(projects)
        .set({ status: body.status, updatedAt: new Date() })
        .where(eq(projects.id, id))
        .returning();
      return sendJson(response, { project: updated[0] });
    }

    return sendJson(response, { error: "Unsupported action." }, 400);
  }

  return notFound(response);
}

async function handleRevision(request: IncomingMessage, response: ServerResponse, id: string) {
  if (request.method !== "POST") return notFound(response);

  const body = await readJson<{ comment?: string }>(request);
  const comment = body.comment?.trim();

  if (!comment) {
    return sendJson(response, { error: "A revision comment is required." }, 400);
  }

  const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  const project = rows[0];
  if (!project) return sendJson(response, { error: "Project not found." }, 404);

  await db.update(projects).set({ status: "Processing", updatedAt: new Date() }).where(eq(projects.id, id));

  const cycleRows = await db.select({ value: max(revisions.cycle) }).from(revisions).where(eq(revisions.projectId, id));
  const cycle = (cycleRows[0]?.value ?? 0) + 1;

  const claudeRevision = await revisePdfWithClaude({
    title: project.title,
    instructions: project.instructions,
    imageNames: project.imageNames,
    templateName: project.templateName,
    previousContent: project.pdfContent,
    revisionComment: comment,
  }).catch(() => null);

  const pdfContent = claudeRevision?.pdfContent ?? composePdfNarrative({
    title: project.title,
    instructions: project.instructions,
    imageNames: project.imageNames,
    templateName: project.templateName,
    previousContent: project.pdfContent,
    revisionComment: comment,
  });

  const summary = claudeRevision?.summary ?? `Revision ${cycle} applied: ${comment.slice(0, 120)}`;

  const createdRevision = await db
    .insert(revisions)
    .values({ projectId: id, cycle, comment, summary })
    .returning();

  const updatedProject = await db
    .update(projects)
    .set({
      status: "Completed",
      pdfContent,
      extractedData: {
        ...project.extractedData,
        revisionCycles: cycle,
        lastRevisionAt: new Date().toISOString(),
        revisionProvider: claudeRevision?.provider ?? "local",
      },
      updatedAt: new Date(),
    })
    .where(eq(projects.id, id))
    .returning();

  return sendJson(response, { project: updatedProject[0], revision: createdRevision[0] });
}

async function handleProjectPdf(response: ServerResponse, id: string) {
  const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  const project = rows[0];

  if (!project) return sendJson(response, { error: "Project not found." }, 404);

  const fileName = slugifyPdfName(project.title);
  const apiBuffer = await generateBlankPdfFromApi({
    title: project.title,
    content: project.pdfContent,
    filename: fileName,
  });

  sendPdf(response, apiBuffer ?? createBlankPdfBuffer(), fileName, apiBuffer ? "blank-pdf-api" : "node-blank");
}

async function handleRequest(request: IncomingMessage, response: ServerResponse) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  const pathname = url.pathname;

  try {
    if (pathname === "/api/health" && request.method === "GET") {
      try {
        await db.execute(sql`select 1`);
        return sendJson(response, { ok: true });
      } catch {
        return sendJson(response, { ok: false }, 500);
      }
    }

    if (pathname === "/api/pdf/blank" && request.method === "GET") {
      return sendPdf(response, createBlankPdfBuffer(), "blank.pdf", "node-blank", "attachment");
    }

    if (pathname === "/api/auth") return await handleAuth(request, response);
    if (pathname === "/api/projects") return await handleProjects(request, response, url);

    const pdfProjectId = getProjectId(pathname, "pdf");
    if (pdfProjectId && request.method === "GET") return await handleProjectPdf(response, pdfProjectId);

    const revisionProjectId = getProjectId(pathname, "revisions");
    if (revisionProjectId) return await handleRevision(request, response, revisionProjectId);

    const projectId = getProjectId(pathname);
    if (projectId) return await handleProject(request, response, projectId);

    return notFound(response);
  } catch (error) {
    console.error(error);
    return sendJson(response, { error: "Backend request failed." }, 500);
  }
}

createServer(handleRequest).listen(port, () => {
  console.log(`CLIC PATTERN API listening on http://localhost:${port}`);
});
