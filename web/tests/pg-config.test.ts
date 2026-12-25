import { afterEach, describe, expect, it } from "vitest";
import { pgConfig, SUPABASE_ROOT_CA } from "@/lib/db/pg-config.mjs";

const pooler = "postgresql://postgres.abcdefghij:p%40ss@aws-0-us-west-1.pooler.supabase.com:5432/postgres";

describe("database connection settings", () => {
  afterEach(() => {
    delete process.env.DATABASE_SSL;
  });

  it("always encrypts and verifies Supabase connections, trusting Supabase's root", () => {
    const c = pgConfig(pooler);
    expect(c.connectionString).toBe(pooler);
    expect(c.ssl?.rejectUnauthorized).toBe(true);
    expect(c.ssl?.ca).toContain(SUPABASE_ROOT_CA);
    expect(SUPABASE_ROOT_CA).toMatch(/^-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----$/);
  });

  it("removes ssl settings from the URL so they cannot override verification", () => {
    const c = pgConfig(`${pooler}?sslmode=require&application_name=ghoomlo`);
    expect(c.connectionString).toBe(`${pooler}?application_name=ghoomlo`);
    expect(c.ssl?.rejectUnauthorized).toBe(true);
  });

  it("leaves local and other databases as the URL says unless asked", () => {
    const local = "postgres://ghoomlo:ghoomlo@localhost:5432/ghoomlo";
    expect(pgConfig(local)).toEqual({ connectionString: local });
    process.env.DATABASE_SSL = "require";
    expect(pgConfig(local).ssl?.rejectUnauthorized).toBe(true);
    process.env.DATABASE_SSL = "no-verify";
    expect(pgConfig(local).ssl?.rejectUnauthorized).toBe(false);
    process.env.DATABASE_SSL = "off";
    expect(pgConfig(pooler)).toEqual({ connectionString: pooler });
  });

  it("does not mistake look-alike hosts for Supabase", () => {
    const fake = "postgres://u:p@notsupabase.com.evil.example:5432/db";
    expect(pgConfig(fake).ssl).toBeUndefined();
  });

  it("copes with a missing or unparseable URL", () => {
    expect(pgConfig(undefined)).toEqual({ connectionString: undefined });
    expect(pgConfig("not a url")).toEqual({ connectionString: "not a url" });
  });
});
