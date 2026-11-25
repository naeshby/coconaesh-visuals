// Build-time prerender. Run after the client build and the server build:
//   vite build                                  -> dist/
//   vite build --ssr src/entry-server.tsx       -> dist-ssr/
//   node scripts/prerender.mjs                  -> writes dist/<route>/index.html
//
// Plain Node, no TypeScript: it loads the compiled server bundle.

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(webRoot, "dist");
const ssrDir = path.join(webRoot, "dist-ssr");

async function findServerEntry() {
  let files;
  try {
    files = await readdir(ssrDir);
  } catch {
    throw new Error(`Cannot read ${ssrDir}. Did the server build run?`);
  }
  const entry = files.find((name) => /^entry-server\.m?js$/.test(name));
  if (!entry) {
    throw new Error(
      `No entry-server bundle in ${ssrDir} (found: ${files.join(", ") || "nothing"}).`,
    );
  }
  return path.join(ssrDir, entry);
}

function outputFile(routePath) {
  if (routePath === "/") return path.join(distDir, "index.html");
  return path.join(distDir, ...routePath.split("/").filter(Boolean), "index.html");
}

const server = await import(pathToFileURL(await findServerEntry()).href);

// Read the empty template once, before the home page overwrites dist/index.html.
const template = await readFile(path.join(distDir, "index.html"), "utf8");

for (const routePath of server.prerenderPaths) {
  const html = server.renderPage(routePath, template);
  const file = outputFile(routePath);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html, "utf8");
  console.log(`prerendered ${routePath} -> ${path.relative(webRoot, file)}`);
}

const notFoundFile = path.join(distDir, "404.html");
await writeFile(notFoundFile, server.renderPage(server.notFoundPath, template), "utf8");
console.log(`prerendered not-found page -> ${path.relative(webRoot, notFoundFile)}`);