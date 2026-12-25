import { defineConfig } from "drizzle-kit";
import { pgConfig } from "./lib/db/pg-config.mjs";

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: pgConfig(process.env.DATABASE_URL).connectionString!, ssl: pgConfig(process.env.DATABASE_URL).ssl },
});
