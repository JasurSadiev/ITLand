// Read-only live policy regression tests; no account or school data is changed.
// Run with the connected project's SUPABASE_DB_URL environment variable.
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const databaseUrl = process.env["SUPABASE_DB_URL"];
const tables = [
  "teacher_working_hours",
  "teacher_availability_exceptions",
  "teacher_blocked_periods",
] as const;

describe.skipIf(!databaseUrl)("live teacher availability privacy", () => {
  for (const table of tables) {
    it(`${table}: every direct read requires the teacher role and teacher management is preserved`, () => {
      if (!databaseUrl) throw new Error("A connected test database is required");
      const sql = `
        SELECT
          (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.${table}'::regclass)
          AND (SELECT count(*) = 2 AND bool_and(
            qual IN ('is_teacher()', 'public.is_teacher()')
            AND roles = ARRAY['authenticated']::name[]
          ) FROM pg_policies WHERE schemaname = 'public' AND tablename = '${table}' AND cmd IN ('SELECT', 'ALL'))
          AND EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = '${table}'
            AND cmd = 'ALL' AND with_check IN ('is_teacher()', 'public.is_teacher()'))
          AND NOT public.is_teacher();
      `;
      let result: string;
      try {
        result = execFileSync("psql", [databaseUrl, "-X", "-At", "-v", "ON_ERROR_STOP=1"], {
          input: sql,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
          timeout: 20000,
        });
      } catch {
        // Do not include psql's command or output: it can contain credentials.
        throw new Error(`Live privacy verification failed for ${table}`);
      }
      expect(result.trim()).toBe("t");
    });
  }
});