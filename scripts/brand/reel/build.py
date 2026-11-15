"""
Assemble the TOPOLUMA 3D terrain reel from the recorded studio clips and the rendered graphics.

    python3 scripts/brand/reel/build.py <workDir> <outDir>

workDir holds clips/n-*.mp4 (recorded in the live studio, re-timed to 30 fps), ov-*.png, card-*.png,
brand/frame_*.png and music.wav (see frames.ts and audio.py). Writes the final reel, the preview and
the cover to outDir.
"""
import subprocess
import sys
from pathlib import Path

work = Path(sys.argv[1])
out = Path(sys.argv[2])
seg = work / "seg"
seg.mkdir(exist_ok=True)
out.mkdir(parents=True, exist_ok=True)
FPS = 30
V = ["-c:v", "libx264", "-preset", "medium", "-crf", "12", "-pix_fmt", "yuv420p", "-r", str(FPS), "-an"]


def run(args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


def fade(label, start, dur, fin=0.45, fout=0.4):
    """Overlay PNG input `label` fading in at `start` and out at the end of its window."""
    if start < 0:  # already visible (continues from the previous shot)
        return f"[{label}]format=rgba"
    parts = [f"fade=in:st={start}:d={fin}:alpha=1"]
    if dur is not None:
        parts.append(f"fade=out:st={start + dur - fout}:d={fout}:alpha=1")
    return f"[{label}]format=rgba,{','.join(parts)}"


def footage(name, clip, length, overlays, start=0.0):
    """A clip trimmed to `length` seconds with fading PNG overlays: [(png, start, dur|None)]."""
    inputs = ["-ss", f"{start}", "-t", f"{length}", "-i", str(work / "clips" / clip)]
    for png, _, _ in overlays:
        inputs += ["-loop", "1", "-t", f"{length}", "-framerate", str(FPS), "-i", str(work / png)]
    chain, last = [], "0:v"
    for k, (_, st, du) in enumerate(overlays, start=1):
        chain.append(fade(f"{k}:v", st, du) + f"[o{k}]")
        chain.append(f"[{last}][o{k}]overlay=0:0:format=auto[v{k}]")
        last = f"v{k}"
    chain.append(f"[{last}]setsar=1,format=yuv420p[vout]")
    run([*inputs, "-filter_complex", ";".join(chain), "-map", "[vout]", "-t", f"{length}", *V, str(seg / f"{name}.mp4")])


def card(name, png, length, overlays):
    """A UI screenshot card with a slow push-in and overlays."""
    frames = round(length * FPS)
    inputs = ["-loop", "1", "-framerate", str(FPS), "-t", f"{length}", "-i", str(work / png)]
    for p, _, _ in overlays:
        inputs += ["-loop", "1", "-t", f"{length}", "-framerate", str(FPS), "-i", str(work / p)]
    zoom = f"[0:v]scale=2160:3840,zoompan=z='1+0.035*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps={FPS}[base]"
    chain, last = [zoom], "base"
    for k, (_, st, du) in enumerate(overlays, start=1):
        chain.append(fade(f"{k}:v", st, du, fin=0.25) + f"[o{k}]")
        chain.append(f"[{last}][o{k}]overlay=0:0:format=auto[v{k}]")
        last = f"v{k}"
    chain.append(f"[{last}]setsar=1,format=yuv420p[vout]")
    run([*inputs, "-filter_complex", ";".join(chain), "-map", "[vout]", "-frames:v", str(frames), *V, str(seg / f"{name}.mp4")])


# --- segments -------------------------------------------------------------------------------
IMG = "ov-credit-imagery.png"
MAP = "ov-credit-map.png"
footage("s1", "n-a-hook.mp4", 3.5, [("ov-1-hook.png", 0.25, 3.1), (IMG, 0.2, None)])
footage("s2", "n-b-transform.mp4", 5.0, [("ov-2-terrain.png", 0.45, 4.3), (IMG, 0.0, None)])
footage("s3", "n-c-orbit.mp4", 6.0, [("ov-3-badge.png", 0.5, 5.2), (IMG, 0.0, None)])
footage("s4", "n-d-contours3d.mp4", 2.5, [("ov-4-verbs-1.png", 0.25, None), (MAP, 0.0, None)], start=0.4)
C = 0.9
card("c1", "card-1-layers.png", C, [("ov-4-verbs-1.png", -1, None), ("ov-credit-map-low.png", -1, None)])
card("c2", "card-2-section.png", C, [("ov-4-verbs-2.png", 0.0, None), ("ov-credit-map-low.png", -1, None)])
card("c3", "card-3-elevation.png", C, [("ov-4-verbs-2.png", -1, None), ("ov-credit-map-low.png", -1, None)])
card("c4", "card-4-plan.png", C, [("ov-4-verbs-3.png", 0.0, None), ("ov-credit-map-low.png", -1, None)])
card("c5", "card-5-export.png", C, [("ov-4-verbs-4.png", 0.0, None), ("ov-credit-map-low.png", -1, None)])
# brand reveal (6 s) held for 0.5 s
run(["-framerate", str(FPS), "-i", str(work / "brand" / "frame_%04d.png"), "-vf", "tpad=stop_mode=clone:stop_duration=0.5,format=yuv420p", *V, str(seg / "s5.mp4")])

# --- edit -----------------------------------------------------------------------------------
# s1 → s2 is one continuous camera move (hard cut); s2 → s3 short dissolve; s3 → s4 dissolve from
# imagery into data; the tool cards cut on the beat; cards → brand fade through black.
order = ["s1", "s2", "s3", "s4", "c1", "c2", "c3", "c4", "c5", "s5"]
lengths = {"s1": 3.5, "s2": 5.0, "s3": 6.0, "s4": 2.5, "c1": C, "c2": C, "c3": C, "c4": C, "c5": C, "s5": 6.5}
xf = {("s2", "s3"): ("fade", 0.3), ("s3", "s4"): ("dissolve", 0.5), ("c5", "s5"): ("fadeblack", 0.4)}
inputs, chain = [], []
for i, s in enumerate(order):
    inputs += ["-i", str(seg / f"{s}.mp4")]
    chain.append(f"[{i}:v]fps={FPS},settb=1/{FPS},format=yuv420p[i{i}]")
cur, cur_len = "i0", lengths["s1"]
for i in range(1, len(order)):
    a, b = order[i - 1], order[i]
    nxt = f"x{i}"
    if (a, b) in xf:
        kind, d = xf[(a, b)]
        chain.append(f"[{cur}][i{i}]xfade=transition={kind}:duration={d}:offset={cur_len - d:.3f},settb=1/{FPS}[{nxt}]")
        cur_len += lengths[b] - d
    else:
        chain.append(f"[{cur}][i{i}]concat=n=2:v=1:a=0,fps={FPS},settb=1/{FPS}[{nxt}]")
        cur_len += lengths[b]
    cur = nxt
total = cur_len
print(f"edit length {total:.2f} s")
audio = ["-i", str(work / "music.wav")]
chain.append(f"[{len(order)}:a]atrim=0:{total:.3f},afade=t=out:st={total - 2.2:.3f}:d=2.2,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]")
final = out / "topoluma-3d-terrain-reel.mp4"
run([*inputs, *audio, "-filter_complex", ";".join(chain), "-map", f"[{cur}]", "-map", "[aout]",
     "-c:v", "libx264", "-profile:v", "high", "-level", "4.2", "-preset", "slow", "-crf", "16", "-maxrate", "20M", "-bufsize", "40M",
     "-pix_fmt", "yuv420p", "-r", str(FPS), "-g", str(FPS * 2), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
     "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", "-t", f"{total:.3f}", str(final)])
# light preview: 540×960, ~2.5 Mb/s
run(["-i", str(final), "-vf", "scale=540:960:flags=lanczos", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-maxrate", "2.5M", "-bufsize", "5M",
     "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", str(out / "topoluma-3d-terrain-preview.mp4")])
print("done", final)
