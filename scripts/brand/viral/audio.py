"""
Original soundtrack for the TOPOLUMA viral video (synthesised here: no samples, no licences).

    python3 scripts/brand/viral/audio.py out.wav

20 s at 120 BPM, timed to the scenes in build.ts:
  0.0-2.0   late-night tension: clock ticks, pencil scratching, a low drone
  2.0-3.5   riser and snare roll under the fast zoom
  3.5       impact as the map becomes 3D terrain, then the groove starts
  3.5-17.0  kick, clap, hats, bass and chord stabs; pops on captions, swooshes on the panels
  17.0      final hit and shimmer, key clicks as topoluma.com types out
  19.5-20.0 the clock ticks again, so the loop back to the start is seamless
48 kHz, stereo, 16-bit WAV.
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 48000
DUR = 20.0
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(11)
L = np.zeros(N)
R = np.zeros(N)


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, kind, fs=SR, output="sos"), x)


def add(sig, at, gain=1.0, pan=0.0):
    i0 = int(at * SR)
    if i0 >= N:
        return
    sig = sig[: N - i0]
    L[i0 : i0 + len(sig)] += sig * gain * np.sqrt(0.5 * (1 - pan))
    R[i0 : i0 + len(sig)] += sig * gain * np.sqrt(0.5 * (1 + pan))


def tt(d):
    return np.arange(int(d * SR)) / SR


def note(f):
    return 440.0 * 2 ** ((f - 69) / 12)


# ---------------------------------------------------------------- sounds

def tick(hi=True):
    x = tt(0.05)
    s = np.sin(2 * np.pi * (2400 if hi else 1800) * x) * np.exp(-x * 160)
    s += filt(rng.standard_normal(len(x)), "high", 3000) * np.exp(-x * 220) * 0.4
    return s


def scratch(d):
    x = tt(d)
    n = filt(rng.standard_normal(len(x)), "band", [1800, 6500])
    strokes = 0.5 + 0.5 * np.sin(2 * np.pi * 5.3 * x + 1.4 * np.sin(2 * np.pi * 1.1 * x))
    strokes = np.clip(strokes, 0, 1) ** 2.5
    return n * strokes * 0.5


def kick():
    x = tt(0.45)
    f = 45 + 110 * np.exp(-x * 30)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-x * 7) + 0.25 * filt(rng.standard_normal(len(x)), "high", 2500) * np.exp(-x * 120)


def clap():
    x = tt(0.25)
    n = filt(rng.standard_normal(len(x)), "band", [900, 4000])
    e = np.exp(-x * 25) * (1 + 0.6 * (np.sin(2 * np.pi * 90 * x) > 0.6))
    return n * e * 0.8


def hat(open_=False):
    x = tt(0.18 if open_ else 0.06)
    return filt(rng.standard_normal(len(x)), "high", 7000) * np.exp(-x * (18 if open_ else 70)) * 0.35


def bass(f, d):
    x = tt(d)
    s = np.sign(np.sin(2 * np.pi * f * x)) * 0.35 + np.sin(2 * np.pi * f * x) * 0.8
    s = filt(s, "low", 420)
    return s * np.minimum(1, x * 80) * np.exp(-x * 2.2)


def stab(freqs, d=0.22):
    x = tt(d)
    s = sum(np.sin(2 * np.pi * f * x) + 0.3 * np.sin(2 * np.pi * 2 * f * x + 0.3) for f in freqs)
    s = filt(s, "low", 3200) / len(freqs)
    return s * np.minimum(1, x * 300) * np.exp(-x * 10)


def pad(freqs, d):
    x = tt(d)
    s = sum(np.sin(2 * np.pi * f * x + 0.4 * np.sin(2 * np.pi * 0.3 * x + k)) for k, f in enumerate(freqs)) / len(freqs)
    env = np.minimum(1, x / 0.4) * np.minimum(1, (d - x) / 0.6)
    return filt(s, "low", 1800) * env


def pop():
    x = tt(0.09)
    f = 1500 * np.exp(-x * 25) + 500
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 45) * 0.6


def swoosh(d=0.28, up=True):
    x = tt(d)
    n = rng.standard_normal(len(x))
    out = np.zeros(len(x))
    steps = 24
    for k in range(steps):
        a, b = int(k * len(x) / steps), int((k + 1) * len(x) / steps)
        fc = 400 + 5000 * ((k / steps) if up else (1 - k / steps))
        out[a:b] = filt(n, "band", [fc * 0.7, min(fc * 1.4, 20000)])[a:b]
    return out * np.sin(np.pi * x / d) ** 2 * 0.7


def impact():
    x = tt(1.6)
    f = 32 + 60 * np.exp(-x * 9)
    boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 2.6)
    crack = filt(rng.standard_normal(len(x)), "band", [200, 6000]) * np.exp(-x * 14) * 0.7
    tail = filt(rng.standard_normal(len(x)), "low", 900) * np.exp(-x * 2.2) * 0.25
    return boom + crack + tail


def riser(d):
    x = tt(d)
    f = 180 * (4.5 ** (x / d))
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.25
    n = rng.standard_normal(len(x))
    noise = np.zeros(len(x))
    for k in range(20):
        a, b = int(k * len(x) / 20), int((k + 1) * len(x) / 20)
        fc = 500 + 7000 * (k / 20) ** 1.5
        noise[a:b] = filt(n, "band", [fc * 0.6, min(fc * 1.6, 20000)])[a:b]
    return (tone + noise * 0.45) * (0.25 + 0.75 * (x / d) ** 0.9)


def key():
    x = tt(0.035)
    return (np.sin(2 * np.pi * 3200 * x) * 0.5 + filt(rng.standard_normal(len(x)), "high", 2000)) * np.exp(-x * 180) * 0.35


def shimmer(d):
    x = tt(d)
    s = sum(np.sin(2 * np.pi * f * x + k) for k, f in enumerate([note(86), note(89), note(93), note(98)])) / 4
    return s * np.minimum(1, x / 0.05) * np.exp(-x * 1.4) * 0.35


# ---------------------------------------------------------------- arrangement

BEAT = 0.5
# 0-2 s: tension
for k in range(4):
    add(tick(k % 2 == 0), k * BEAT, 0.55)
add(scratch(1.9), 0.05, 0.55, pan=0.25)
add(pad([note(38), note(45)], 2.2), 0.0, 0.32)
add(swoosh(0.3, up=True), 1.72, 0.7)
# 2-3.5 s: riser and roll
add(riser(1.5), 2.0, 0.7)
add(pad([note(38), note(45), note(50)], 1.6), 2.0, 0.3)
for k in range(6):
    add(tick(k % 2 == 0), 2.0 + k * 0.25, 0.45)
roll = [2.0 + i * 0.25 for i in range(2)] + [2.5 + i * 0.125 for i in range(4)] + [3.0 + i * 0.0625 for i in range(8)]
for i, at in enumerate(roll):
    add(clap(), at, 0.15 + 0.45 * i / len(roll), pan=0.1)
# 3.5 s: impact, then the groove until 17 s
add(impact(), 3.5, 0.95)
chords = [[note(62), note(65), note(69), note(76)], [note(58), note(62), note(65), note(69)], [note(65), note(69), note(72), note(76)], [note(60), note(64), note(67), note(74)]]
roots = [note(38), note(34), note(41), note(36)]
groove_end = 17.0
b = 3.5
bar = 0
while b < groove_end - 1e-6:
    for q in range(4):
        at = b + q * BEAT
        if at >= groove_end:
            break
        add(kick(), at, 0.9)
        if q in (1, 3):
            add(clap(), at, 0.42, pan=-0.05)
        add(hat(), at + BEAT / 2, 0.5, pan=0.3)
        add(hat(), at, 0.25, pan=-0.3)
        add(bass(roots[bar % 4], 0.45), at, 0.55)
        if q in (1, 3):
            add(stab(chords[bar % 4]), at + BEAT / 2, 0.32, pan=0.15 if q == 1 else -0.15)
    b += 4 * BEAT
    bar += 1
# sparkle over the contours scene
for i in range(12):
    add(stab([chords[i % 4][i % 3] * 2], 0.18), 7.5 + i * 0.25, 0.18, pan=-0.4 + 0.8 * (i % 2))
# captions and panels
for at in (2.05, 3.6, 7.55, 10.55, 11.55, 12.55, 13.55):
    add(pop(), at, 0.5)
for at in (10.5, 11.5, 12.5):
    add(swoosh(0.22, up=False), at - 0.04, 0.45, pan=0.4)
add(swoosh(0.35, up=True), 16.65, 0.6)
# 17 s: end card
add(impact(), 17.0, 0.7)
add(shimmer(2.8), 17.0, 0.8)
add(pad([note(53), note(57), note(60), note(65)], 3.0), 17.0, 0.35)
for i in range(12):
    add(key(), 17.3 + i * 0.045, 0.6, pan=-0.2 + 0.4 * (i % 2))
# back to the clock, as at the start
add(tick(True), 19.5, 0.55)

# ---------------------------------------------------------------- master

mix = np.stack([L, R], axis=1)
mix = filt(mix.T, "high", 28).T
rms = np.sqrt(np.mean(mix**2))
mix *= 10 ** (-14.5 / 20) / max(rms, 1e-9)
mix = 0.95 * np.tanh(mix / 0.95)  # soft limiter: peaks stay under -0.5 dBFS
fade = int(0.01 * SR)
mix[:fade] *= np.linspace(0, 1, fade)[:, None]
mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
wavfile.write(sys.argv[1] if len(sys.argv) > 1 else "viral.wav", SR, (mix * 32767).astype(np.int16))
print("peak", float(np.max(np.abs(mix))), "rms dBFS", float(20 * np.log10(np.sqrt(np.mean(mix**2)))))
