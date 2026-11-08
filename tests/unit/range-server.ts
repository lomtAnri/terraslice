import { createReadStream, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";

/** A static file server with HTTP Range support, like S3, for Cloud Optimized GeoTIFF tests. */
export function startRangeServer(dir: string): Promise<{ url: string; requests: string[]; close: () => Promise<void> }> {
  const requests: string[] = [];
  const server = http.createServer((req, res) => {
    const file = path.join(dir, decodeURIComponent((req.url || "/").split("?")[0]).replace(/^\/+/, ""));
    requests.push(`${req.method} ${req.url} ${req.headers.range ?? ""}`);
    let size: number;
    try { size = statSync(file).size; } catch { res.writeHead(404); res.end("Not Found"); return; }
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
    if (!m) { res.writeHead(200, { "content-length": size, "accept-ranges": "bytes" }); createReadStream(file).pipe(res); return; }
    const start = Number(m[1]), end = Math.min(size - 1, m[2] ? Number(m[2]) : size - 1);
    res.writeHead(206, { "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1, "accept-ranges": "bytes" });
    createReadStream(file, { start, end }).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => {
    const { port } = server.address() as { port: number };
    resolve({ url: `http://127.0.0.1:${port}`, requests, close: () => new Promise((r) => server.close(() => r())) });
  }));
}
