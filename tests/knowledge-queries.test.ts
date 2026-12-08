import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import Database from "better-sqlite3";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";

import * as schema from "../db/schema";

const repo = path.resolve(import.meta.dirname, "..");
const migrateScript = path.join(repo, "scripts", "migrate.mjs");
const migrations = path.join(repo, "drizzle");

describe("knowledge_queries SQLite persistence", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "beeblio-knowledge-queries-"));
  const databasePath = path.join(dir, "beeblio.sqlite");
  execFileSync(process.execPath, [migrateScript, databasePath, migrations], { stdio: "pipe" });
  const client = new Database(databasePath);
  client.pragma("foreign_keys = ON");
  const db = drizzle(client, { schema });

  after(() => {
    client.close();
    rmSync(dir, { recursive: true, force: true });
  });

  test("persists, summarizes, paginates, fetches, and deletes Q&A history entries", async () => {
    const [project] = await db
      .insert(schema.projects)
      .values({ userId: "local", slug: "demo-project", name: "Demo Project" })
      .returning();

    const t1 = new Date(1_700_000_000_001);
    const t2 = new Date(1_700_000_000_002);
    const t3 = new Date(1_700_000_000_003);

    const [first] = await db
      .insert(schema.knowledgeQueries)
      .values({
        projectId: project.id,
        userId: "local",
        query: "First question",
        answer: "A".repeat(250),
        citations: [{ filePath: "References/a.pdf", fileName: "a.pdf", pageNumber: 2, excerpt: "Snippet A" }],
        model: "gemini-3.5-flash-lite",
        source: "panel",
        createdAt: t1,
      })
      .returning();

    const [second] = await db
      .insert(schema.knowledgeQueries)
      .values({
        projectId: project.id,
        userId: "local",
        query: "Second question",
        answer: "Second answer",
        citations: [
          { filePath: "References/a.pdf", fileName: "a.pdf" },
          { filePath: "References/b.pdf", fileName: "b.pdf" },
        ],
        source: "panel",
        createdAt: t2,
      })
      .returning();

    // Non-panel entry should be excluded from panel queries.
    await db.insert(schema.knowledgeQueries).values({
      projectId: project.id,
      userId: "local",
      query: "Agent question",
      answer: "Agent answer",
      citations: [],
      source: "agent",
      createdAt: t3,
    });

    const page1 = await db
      .select({
        id: schema.knowledgeQueries.id,
        query: schema.knowledgeQueries.query,
        answerSnippet: sql<string>`substr(${schema.knowledgeQueries.answer}, 1, 220)`,
        citationCount: sql<number>`coalesce(json_array_length(${schema.knowledgeQueries.citations}), 0)`,
        createdAt: schema.knowledgeQueries.createdAt,
      })
      .from(schema.knowledgeQueries)
      .where(and(eq(schema.knowledgeQueries.projectId, project.id), eq(schema.knowledgeQueries.source, "panel")))
      .orderBy(desc(schema.knowledgeQueries.createdAt), desc(schema.knowledgeQueries.id))
      .limit(2);

    assert.equal(page1.length, 2);
    assert.equal(page1[0].id, second.id);
    assert.equal(Number(page1[0].citationCount), 2);
    assert.equal(page1[1].id, first.id);
    assert.equal(page1[1].answerSnippet.length, 220);
    assert.equal(Number(page1[1].citationCount), 1);

    // Millisecond cursor pagination returns older entries cleanly.
    const older = await db
      .select({ id: schema.knowledgeQueries.id })
      .from(schema.knowledgeQueries)
      .where(and(
        eq(schema.knowledgeQueries.projectId, project.id),
        eq(schema.knowledgeQueries.source, "panel"),
        lt(schema.knowledgeQueries.createdAt, page1[0].createdAt),
      ))
      .orderBy(desc(schema.knowledgeQueries.createdAt), desc(schema.knowledgeQueries.id));
    assert.deepEqual(older.map((row) => row.id), [first.id]);

    // Full detail includes JSON citations.
    const detail = await db.query.knowledgeQueries.findFirst({
      where: and(eq(schema.knowledgeQueries.id, first.id), eq(schema.knowledgeQueries.projectId, project.id)),
    });
    assert.equal(detail?.citations.length, 1);
    assert.equal(detail?.citations[0].excerpt, "Snippet A");

    // Delete single entry and verify cascade on project delete.
    await db.delete(schema.knowledgeQueries).where(eq(schema.knowledgeQueries.id, first.id));
    await db.delete(schema.projects).where(eq(schema.projects.id, project.id));
    const remaining = await db.select().from(schema.knowledgeQueries);
    assert.equal(remaining.length, 0);
  });
});
