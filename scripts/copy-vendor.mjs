// Copies MapLibre's self-contained worker bundle into public/ so the browser can
// load it from our own origin. MapLibre 6 resolves its worker relative to
// import.meta.url, which points into a hashed bundler chunk after Next.js builds
// the app, so we serve the file ourselves and pass the URL to setWorkerUrl().
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "node_modules/maplibre-gl/package.json"), "utf8"));
const src = join(root, "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs");
const outDir = join(root, "public/vendor");
mkdirSync(outDir, { recursive: true });
copyFileSync(src, join(outDir, "maplibre-gl-worker.mjs"));
console.log(`copied maplibre-gl-worker.mjs (v${pkg.version}) to public/vendor`);

// pdf.js renders PDF pages in a worker of its own; serve it from our origin too
const pdfPkg = JSON.parse(readFileSync(join(root, "node_modules/pdfjs-dist/package.json"), "utf8"));
copyFileSync(join(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"), join(outDir, "pdf.worker.min.mjs"));
console.log(`copied pdf.worker.min.mjs (v${pdfPkg.version}) to public/vendor`);
