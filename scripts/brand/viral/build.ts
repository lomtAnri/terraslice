/**
 * TOPOLUMA viral video ("Still tracing contour lines by hand?"), 20 s, 30 fps.
 *
 *   npx tsx scripts/brand/viral/build.ts <workDir> <en|ka> <9x16|1x1> [stills]
 *
 * The terrain footage is the real TOPOLUMA studio, recorded from its map canvas for the 3D reel
 * (see public/brand/social/videos/topoluma-reel-production-notes.md); the panels are real studio
 * screenshots. Graphics drawn here: the opening "tracing by hand" illustration, captions, credits
 * and the end card. Each scene is encoded to its own MP4 and the scenes are joined with -c copy;
 * sound is added afterwards (mux.sh).
 *
 * With "stills" it only writes PNG previews of the busiest frame of every scene, for checking.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import sharp from "sharp";
import { C, drawField, field, lockup, n } from "../social-assets";

const [, , WORK = "/home/claude/viral", LANG = "en", ASPECT = "9x16", MODE] = process.argv;
const W = 1080, H = ASPECT === "1x1" ? 1080 : 1920, FPS = 30;
const SQ = ASPECT === "1x1";
const CLIPS = "/home/claude/reel/clips", UI = "/home/claude/reel/ui";
const OUT = path.join(WORK, `${LANG}-${ASPECT}`);
mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- copy

const T = {
  en: {
    hook: ["Still tracing", "contour lines", "by hand?"],
    counter: "contour 1 of 247",
    pick: ["Pick any place", "on Earth"],
    terrain: ["…and it turns into", "real 3D terrain"],
    contours: ["247 contour lines.", "Seconds, not nights."],
    contoursSub: "interval 0.25–100 m",
    cards: ["Sections", "Site analysis", "DXF · IFC · STL · OBJ"],
    free: ["Free during the beta.", "No account to export."],
    end: "Your site in 3D. In seconds.",
    thumb: ["Contour lines", "in seconds"],
  },
  ka: {
    hook: ["ჰორიზონტალებს", "ისევ ხელით", "ხაზავ?"],
    counter: "ჰორიზონტალი 1 / 247",
    pick: ["აირჩიე ნებისმიერი", "ადგილი დედამიწაზე"],
    terrain: ["…და ის რეალურ", "3D რელიეფად იქცევა"],
    contours: ["247 ჰორიზონტალი.", "წამებში, არა ღამეებში."],
    contoursSub: "ბიჯი 0.25–100 მ",
    cards: ["ჭრილები", "ნაკვეთის ანალიზი", "DXF · IFC · STL · OBJ"],
    free: ["ბეტაში უფასოა.", "ანგარიში არ გჭირდება."],
    end: "შენი ნაკვეთი 3D-ში. წამებში.",
    thumb: ["ჰორიზონტალები", "წამებში"],
  },
}[LANG === "ka" ? "ka" : "en"];

// ---------------------------------------------------------------- type: Geist + Noto Sans Georgian

const GEIST = fontkit.create(readFileSync(path.resolve(__dirname, "../../../node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf"))) as unknown as FK;
const GEIST_MONO = fontkit.create(readFileSync(path.resolve(__dirname, "../../../node_modules/geist/dist/fonts/geist-mono/GeistMono-Regular.ttf"))) as unknown as FK;
const KA = fontkit.create(readFileSync(path.join(process.env.HOME ?? "/root", ".fonts/NotoSansGeorgian-700.ttf"))) as unknown as FK;
interface FK { layout: (t: string) => { advanceWidth: number }; unitsPerEm: number }
const isKa = (ch: string) => /[Ⴀ-ჿᲐ-Ჿⴀ-⴯]/.test(ch);
/** Width in px of a string that may mix Georgian and Latin, the way the renderer falls back. */
function width(s: string, size: number, mono = false) {
  let w = 0, run = "", ka = false;
  const flush = () => { if (!run) return; const f = ka ? KA : mono ? GEIST_MONO : GEIST; w += (f.layout(run).advanceWidth / f.unitsPerEm) * size; run = ""; };
  for (const ch of s) { const k = isKa(ch); if (k !== ka) { flush(); ka = k; } run += ch; }
  flush();
  return w;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const SANS = "Geist, 'Noto Sans Georgian', sans-serif";
const MONO = "'Geist Mono', 'Noto Sans Georgian', monospace";
const txt = (x: number, y: number, s: string, size: number, fill: string, o: { anchor?: string; mono?: boolean; weight?: number; op?: number } = {}) =>
  `<text x="${n(x)}" y="${n(y)}" font-family="${o.mono ? MONO : SANS}" font-size="${n(size)}" font-weight="${o.weight ?? 700}" fill="${fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ""}${o.op !== undefined ? ` opacity="${n(o.op)}"` : ""}>${esc(s)}</text>`;
const svgDoc = (body: string, bg?: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg ? `<rect width="${W}" height="${H}" fill="${bg}"/>` : ""}${body}</svg>`;

/**
 * Subtitle-style caption: each line on its own dark rounded box, centred, inside the area that the
 * TikTok / Reels interface leaves free (clear of the action column on the right).
 */
const SAFE_L = 64, SAFE_R = SQ ? 1016 : 940;
function caption(lines: string[], cy: number, o: { size?: number; accent?: number; sub?: string; op?: number; dy?: number; scale?: number } = {}) {
  const maxW = SAFE_R - SAFE_L - 56;
  let size = (o.size ?? (SQ ? 70 : 82)) * (o.scale ?? 1);
  size = Math.min(size, ...lines.map((l) => size * (maxW / width(l, size))));
  const lh = size * 1.32, cx = (SAFE_L + SAFE_R) / 2;
  const top = cy - (lines.length * lh) / 2 + (o.dy ?? 0);
  let s = `<g${o.op !== undefined ? ` opacity="${n(o.op)}"` : ""}>`;
  lines.forEach((l, i) => {
    const w = width(l, size) + 52, y = top + i * lh;
    s += `<rect x="${n(cx - w / 2)}" y="${n(y)}" width="${n(w)}" height="${n(size * 1.22)}" rx="${n(size * 0.24)}" fill="#0e1011" fill-opacity="0.86"/>`;
    s += txt(cx, y + size * 0.9, l, size, i === (o.accent ?? -1) ? "#9cc9a6" : C.fg, { anchor: "middle" });
  });
  if (o.sub) {
    const ss = size * 0.42, y = top + lines.length * lh + ss * 0.6, w = width(o.sub, ss, true) + 36;
    s += `<rect x="${n(cx - w / 2)}" y="${n(y)}" width="${n(w)}" height="${n(ss * 1.7)}" rx="${n(ss * 0.4)}" fill="#0e1011" fill-opacity="0.8"/>` + txt(cx, y + ss * 1.18, o.sub, ss, "#9cc9a6", { anchor: "middle", mono: true, weight: 400 });
  }
  return s + "</g>";
}

/** Small attribution lines low on the frame (above the platform's caption area in 9:16). */
function credit(lines: string[]) {
  const y0 = SQ ? H - 60 - (lines.length - 1) * 24 : H - 440;
  return lines.map((l, i) => txt(SAFE_L, y0 + i * 26, l, 19, "#e4e2db", { mono: true, weight: 400, op: 0.92 })).join("");
}
const CREDIT_IMAGERY = ["Imagery: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0)", "Elevation: Mapterhorn (Copernicus GLO-30) · TOPOLUMA studio"];
const CREDIT_MAP = ["Elevation: Mapterhorn · Map © OpenMapTiles © OpenStreetMap contributors", "Real TOPOLUMA studio footage"];

// ---------------------------------------------------------------- encoding

const X264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS), "-video_track_timescale", "15360"];
function run(args: string[], stdin?: (w: NodeJS.WritableStream) => Promise<void>) {
  return new Promise<void>((res, rej) => {
    const p = spawn("ffmpeg", ["-v", "error", "-y", ...args], { stdio: [stdin ? "pipe" : "ignore", "inherit", "inherit"] });
    p.on("exit", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}: ${args.join(" ")}`))));
    if (stdin) stdin(p.stdin!).then(() => p.stdin!.end(), rej);
  });
}
async function encodeFrames(name: string, frames: number, draw: (f: number) => Promise<Buffer>) {
  const tmp = path.join(OUT, `${name}.part.mp4`), dst = path.join(OUT, `${name}.mp4`);
  await run(["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-", ...X264, "-an", tmp], async (w) => {
    for (let f = 0; f < frames; f++) {
      const buf = await draw(f);
      if (!w.write(buf)) await new Promise((r) => w.once("drain", r));
    }
  });
  renameSync(tmp, dst);
}
const raw = (img: import("sharp").Sharp) => img.removeAlpha().raw().toBuffer();
const png = (svg: string) => sharp(Buffer.from(svg), { density: 72 }).png().toBuffer();

/** A footage scene: a real studio clip, re-timed, framed for the aspect, with a caption that slides in. */
async function footage(name: string, clip: string, from: number, to: number, dur: number, o: { focusY?: number; zoom?: number; caption: string; credit: string[]; flash?: boolean }) {
  const ov = path.join(OUT, `${name}-ov.png`), cr = path.join(OUT, `${name}-cr.png`);
  writeFileSync(ov, await png(svgDoc(o.caption)));
  writeFileSync(cr, await png(svgDoc(credit(o.credit))));
  const speed = (to - from) / dur, z = o.zoom ?? 1;
  const cw = Math.round(1080 / z), ch = Math.round((SQ ? 1080 : 1920) / z);
  const cy = Math.round(Math.max(0, Math.min(1920 - ch, (o.focusY ?? 0.5) * 1920 - ch / 2)));
  const frame = `crop=${cw}:${ch}:${Math.round((1080 - cw) / 2)}:${cy},scale=${W}:${H}:flags=lanczos,setsar=1`;
  const flash = o.flash ? ",fade=in:st=0:d=0.14:color=white" : "";
  const tmp = path.join(OUT, `${name}.part.mp4`);
  await run([
    "-ss", String(from), "-t", String(to - from), "-i", path.join(CLIPS, clip), "-loop", "1", "-i", ov, "-loop", "1", "-i", cr,
    "-filter_complex",
    `[0:v]setpts=(PTS-STARTPTS)/${speed},fps=${FPS},${frame}${flash}[v];` +
    `[1:v]format=rgba,fade=in:st=0.05:d=0.16:alpha=1[o];[2:v]format=rgba[c];` +
    `[v][o]overlay=x=0:y='40*max(0,1-t/0.22)':shortest=1[v2];[v2][c]overlay=0:0:shortest=1,trim=duration=${dur}[out]`,
    "-map", "[out]", ...X264, "-an", tmp,
  ]);
  renameSync(tmp, path.join(OUT, `${name}.mp4`));
}

// ---------------------------------------------------------------- drawn scenes

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);

const FIELD = field(31, W, H, { levels: SQ ? 30 : 44 });
const fieldBg = png(svgDoc(drawField(FIELD, { minor: "#3d3833", index: "#8c6c4a", minorW: 1.5, indexW: 2.8 }) + `<defs><radialGradient id="vg" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#0e1011" stop-opacity="0"/><stop offset="1" stop-color="#0e1011" stop-opacity="0.85"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#vg)"/>`, C.ink));

/** The index contour that the "hand" traces: the longest one that stays inside the frame. */
const TRACE = (() => {
  // a long contour in the lower middle of the frame, away from the caption
  const score = (l: { pts: [number, number][] }) => {
    const cx = l.pts.reduce((a, p) => a + p[0], 0) / l.pts.length, cy = l.pts.reduce((a, p) => a + p[1], 0) / l.pts.length;
    const inFrame = l.pts.every(([x, y]) => x > 30 && x < W - 30 && y > H * 0.5 && y < H - 60);
    return (inFrame ? 1000 : 0) + Math.min(l.pts.length, 400) - Math.abs(cx - W / 2) * 0.3 - Math.abs(cy - H * 0.74) * 0.2;
  };
  return FIELD.indexLines.reduce((a, b) => (score(b) > score(a) ? b : a)).pts;
})();
/** A shaky, slow, hand-made copy of that contour, drawn up to fraction p. */
function handTrace(p: number) {
  const k = Math.max(2, Math.floor(TRACE.length * p));
  const pts = TRACE.slice(0, k).map(([x, y], i) => [x + 5 * Math.sin(i * 0.9) + 3 * Math.sin(i * 2.7), y + 5 * Math.cos(i * 1.3) + 2 * Math.sin(i * 3.1)]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join("");
  const [tx, ty] = pts[pts.length - 1];
  const cursor = `<g transform="translate(${n(tx)} ${n(ty)})"><circle r="14" fill="none" stroke="#ecebe6" stroke-width="2.5"/><path d="M-26 0H-9M9 0H26M0 -26V-9M0 9V26" stroke="#ecebe6" stroke-width="2.5"/></g>`;
  return `<path d="${d}" fill="none" stroke="#e08a4f" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` + cursor;
}

function hookLayer(t: number, withCaption = true) {
  // a clock in the corner: it is late, and this is contour number one
  const blink = Math.floor(t * 2) % 2 === 0 ? ":" : " ";
  const y1 = SQ ? 56 : 200, y2 = SQ ? 146 : 300;
  let s = `<rect x="${SAFE_L}" y="${y1}" width="330" height="80" rx="16" fill="#0e1011" fill-opacity="0.88" stroke="#4a5052" stroke-width="2"/>` + txt(SAFE_L + 26, y1 + 55, `03${blink}47 AM`, 42, "#ecebe6", { mono: true, weight: 400 });
  const cw = width(T.counter, 34, true) + 48;
  s += `<rect x="${SAFE_L}" y="${y2}" width="${n(cw)}" height="68" rx="14" fill="#0e1011" fill-opacity="0.88" stroke="#e08a4f" stroke-width="2"/>` + txt(SAFE_L + 24, y2 + 46, T.counter, 34, "#e08a4f", { mono: true, weight: 400 });
  s += handTrace(0.04 + 0.4 * clamp(t / 2));
  if (withCaption) s += caption(T.hook, SQ ? H * 0.5 : H * 0.44, { accent: 2, size: SQ ? 80 : 100, scale: 1 + 0.06 * (1 - easeOut(t / 0.25)) });
  return s;
}

async function hookScene() {
  const bg = await fieldBg;
  await encodeFrames("s1-hook", 2 * FPS, async (f) => {
    const t = f / FPS;
    const z = 1 + 0.025 * t; // slow push-in
    const base = await sharp(bg).resize(Math.round(W * z), Math.round(H * z)).extract({ left: Math.round((W * z - W) / 2), top: Math.round((H * z - H) / 2), width: W, height: H }).png().toBuffer();
    return raw(sharp(base).composite([{ input: await png(svgDoc(hookLayer(t))) }]));
  });
}

async function cardsScene() {
  const bg = await fieldBg;
  const files = ["2-section.jpg", "3-elevation.jpg", "5-export.jpg"];
  const cardW = SQ ? 640 : 920;
  const cards = await Promise.all(files.map(async (f) => {
    const meta = await sharp(path.join(UI, f)).metadata();
    const crop = await sharp(path.join(UI, f)).extract({ left: 0, top: 0, width: meta.width!, height: meta.height! - 34 }).resize({ width: cardW }).png().toBuffer();
    const m = await sharp(crop).metadata();
    const mask = Buffer.from(`<svg width="${m.width}" height="${m.height}"><rect width="${m.width}" height="${m.height}" rx="22"/></svg>`);
    return { buf: await sharp(crop).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer(), w: m.width!, h: m.height! };
  }));
  const dim = await sharp(bg).modulate({ brightness: 0.75 }).png().toBuffer();
  await encodeFrames("s5-cards", 3 * FPS, async (f) => {
    const i = Math.min(2, Math.floor(f / FPS)), t = (f % FPS) / FPS;
    const c = cards[i];
    const slide = Math.round((1 - easeOut(t / 0.2)) * 220);
    const z = 1 + 0.035 * t;
    const zw = Math.round(c.w * z), zh = Math.round(c.h * z);
    const img = await sharp(c.buf).resize(zw, zh).png().toBuffer();
    const x = Math.round((W - zw) / 2) + slide, y = SQ ? Math.round(H - zh - 40) : Math.round(H * 0.525 - zh / 2);
    const frameSvg = `<rect x="${x - 2}" y="${y - 2}" width="${zw + 4}" height="${zh + 4}" rx="24" fill="none" stroke="#4a5052" stroke-width="2"/>` +
      caption([T.cards[i]], SQ ? 150 : H * 0.2, { accent: i === 2 ? 0 : -1, scale: 1 + 0.05 * (1 - easeOut(t / 0.2)) }) + credit([CREDIT_MAP[0], "Real TOPOLUMA studio screenshot"]);
    return raw(sharp(dim).composite([{ input: img, left: Math.max(0, Math.min(W - zw, x)), top: y }, { input: await png(svgDoc(frameSvg)) }]));
  });
}

async function endScene() {
  const bg = await fieldBg;
  const l = lockup(0, 0, SQ ? 84 : 104, "dark");
  // the first frame of the video, so the last 0.3 s can fade into it and the loop has no seam
  const first = await raw(sharp(bg).composite([{ input: await png(svgDoc(hookLayer(0))) }]));
  await encodeFrames("s7-end", 3 * FPS, async (f) => {
    const t = f / FPS;
    const k = easeOut(t / 0.35);
    const cy = SQ ? H * 0.42 : H * 0.44;
    const lh = SQ ? 84 : 104;
    let s = `<g opacity="${n(k)}" transform="translate(${n((W - l.w) / 2)} ${n(cy - lh - 70 + 30 * (1 - k))})">${l.svg}</g>`;
    const url = "topoluma.com", us = SQ ? 92 : 112;
    const shown = url.slice(0, Math.max(0, Math.min(url.length, Math.floor((t - 0.3) / 0.045))));
    s += txt(W / 2, cy + us * 0.75, shown, us, "#9cc9a6", { anchor: "middle", mono: true, weight: 400 });
    s += caption([T.end], cy + us * 1.9, { size: SQ ? 44 : 52, op: easeOut((t - 0.9) / 0.3) });
    const frame = await raw(sharp(bg).composite([{ input: await png(svgDoc(s)) }]));
    const fade = clamp((t - 2.7) / 0.3);
    if (fade > 0) for (let i = 0; i < frame.length; i++) frame[i] = Math.round(frame[i] * (1 - fade) + first[i] * fade);
    return frame;
  });
}

// ---------------------------------------------------------------- run

async function main() {
  const cy = SQ ? H * 0.2 : H * 0.27;
  const scenes = {
    s2: () => footage("s2-pick", "n-a-hook.mp4", 0, 3.5, 1.5, { caption: caption(T.pick, cy), credit: CREDIT_IMAGERY }),
    s3: () => footage("s3-terrain", "n-b-transform.mp4", 0, 5.0, 4.0, { caption: caption(T.terrain, cy, { accent: 1 }), credit: CREDIT_IMAGERY, flash: true }),
    s4: () => footage("s4-contours", "n-d-contours3d.mp4", 0.3, 4.0, 3.0, { focusY: 0.66, zoom: SQ ? 1.35 : 1.18, caption: caption(T.contours, cy, { accent: 1, sub: T.contoursSub }), credit: CREDIT_MAP }),
    s6: () => footage("s6-free", "n-c-orbit.mp4", 0.4, 5.6, 3.5, { caption: caption(T.free, cy, { accent: 0 }), credit: CREDIT_IMAGERY }),
  };
  if (MODE === "thumbs") {
    // cover / thumbnail: the real 3D contour mesh, a big caption, the brand and the address
    const z = SQ ? 1.35 : 1.18, cw = Math.round(1080 / z), ch = Math.round((SQ ? 1080 : 1920) / z);
    const top = Math.round(Math.max(0, Math.min(1920 - ch, 0.66 * 1920 - ch / 2)));
    const fr = path.join(OUT, "thumb-frame.png");
    await run(["-ss", "3.2", "-i", path.join(CLIPS, "n-d-contours3d.mp4"), "-frames:v", "1", "-vf", `crop=${cw}:${ch}:${Math.round((1080 - cw) / 2)}:${top},scale=${W}:${H}`, fr]);
    const l = lockup(SAFE_L, SQ ? 48 : 150, SQ ? 52 : 64, "dark");
    const url = "topoluma.com", us = SQ ? 64 : 80, uw = width(url, us, true) + 60, uy = SQ ? H - 250 : H * 0.655;
    const over = l.svg + caption(T.thumb, SQ ? H * 0.3 : H * 0.3, { accent: 1, size: SQ ? 104 : 128 }) +
      `<rect x="${n((W - uw) / 2)}" y="${n(uy)}" width="${n(uw)}" height="${n(us * 1.45)}" rx="${n(us * 0.3)}" fill="#0e1011" fill-opacity="0.88"/>` + txt(W / 2, uy + us * 1.03, url, us, "#9cc9a6", { anchor: "middle", mono: true, weight: 400 }) + credit(CREDIT_MAP);
    const cover = path.join(WORK, `cover-${LANG}-${ASPECT}.png`);
    await sharp(fr).composite([{ input: await png(svgDoc(over)) }]).png().toFile(cover);
    if (!SQ) await sharp(cover).extract({ left: 0, top: 150, width: 1080, height: 1620 }).resize(1000, 1500).png().toFile(path.join(WORK, `pin-${LANG}-1000x1500.png`));
    return;
  }
  if (MODE === "stills") {
    // busiest moment of each drawn scene, plus each caption over a real frame
    const bg = await fieldBg;
    await sharp(bg).composite([{ input: await png(svgDoc(hookLayer(1.6))) }]).jpeg({ quality: 88 }).toFile(path.join(OUT, "still-s1.jpg"));
    for (const [name, clip, at, capt, cr, fy, z] of [
      ["s2", "n-a-hook.mp4", 2.4, caption(T.pick, cy), CREDIT_IMAGERY, 0.5, 1],
      ["s3", "n-b-transform.mp4", 4.6, caption(T.terrain, cy, { accent: 1 }), CREDIT_IMAGERY, 0.5, 1],
      ["s4", "n-d-contours3d.mp4", 3.0, caption(T.contours, cy, { accent: 1, sub: T.contoursSub }), CREDIT_MAP, 0.66, SQ ? 1.35 : 1.18],
      ["s6", "n-c-orbit.mp4", 3.0, caption(T.free, cy, { accent: 0 }), CREDIT_IMAGERY, 0.5, 1],
    ] as [string, string, number, string, string[], number, number][]) {
      const fr = path.join(OUT, `${name}-frame.png`);
      const cw = Math.round(1080 / z), ch = Math.round((SQ ? 1080 : 1920) / z);
      const top = Math.round(Math.max(0, Math.min(1920 - ch, fy * 1920 - ch / 2)));
      await run(["-ss", String(at), "-i", path.join(CLIPS, clip), "-frames:v", "1", "-vf", `crop=${cw}:${ch}:${Math.round((1080 - cw) / 2)}:${top},scale=${W}:${H}`, fr]);
      await sharp(fr).composite([{ input: await png(svgDoc(capt + credit(cr))) }]).jpeg({ quality: 88 }).toFile(path.join(OUT, `still-${name}.jpg`));
    }
    return;
  }
  // "only:s5" re-renders one scene and joins the existing files again
  const only = MODE?.startsWith("only:") ? MODE.slice(5) : "";
  const todo: [string, () => Promise<void>][] = [["s1", hookScene], ["s2", scenes.s2], ["s3", scenes.s3], ["s4", scenes.s4], ["s5", cardsScene], ["s6", scenes.s6], ["s7", endScene]];
  for (const [k, fn] of todo) if (!only || only === k) await fn();
  const list = ["s1-hook", "s2-pick", "s3-terrain", "s4-contours", "s5-cards", "s6-free", "s7-end"].map((s) => `file '${path.join(OUT, s + ".mp4")}'`).join("\n");
  writeFileSync(path.join(OUT, "list.txt"), list + "\n");
  const tmp = path.join(OUT, "video.part.mp4");
  await run(["-f", "concat", "-safe", "0", "-i", path.join(OUT, "list.txt"), "-c", "copy", tmp]);
  renameSync(tmp, path.join(OUT, "video.mp4"));
  if (!existsSync(path.join(OUT, "video.mp4"))) throw new Error("no output");
  console.log(path.join(OUT, "video.mp4"));
}

main().catch((e) => { console.error(e); process.exit(1); });
