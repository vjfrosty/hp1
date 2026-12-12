import { spawnSync } from "node:child_process";
import { createSerwistRoute } from "@serwist/turbopack";

const revision =
  process.env.VERCEL_GIT_COMMIT_SHA ||
  spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout?.trim() ||
  crypto.randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  additionalPrecacheEntries: [{ url: "/offline", revision }],
  swSrc: "app/sw.ts",
  useNativeEsbuild: true,
  // Only public, user-independent files go into the precache. Both roots are
  // ones Serwist rewrites to served URLs; a bare `**/*` also picked up source
  // files such as app/globals.css, whose 404 failed every install.
  globPatterns: [".next/static/**/*.{js,css,woff2}", "public/**/*.{png,svg,jpg,webmanifest}"],
});
