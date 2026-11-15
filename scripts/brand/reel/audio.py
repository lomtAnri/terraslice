"""
Original soundtrack for the TOPOLUMA 3D terrain reel (synthesised here; no samples, no licences).

    python3 scripts/brand/reel/audio.py out.wav [duration_seconds]

Layers: a slow ambient pad (D minor add9 → B♭maj7 → F → C sus), a sub drone, a restrained impact
when the map turns into terrain, soft whooshes at scene changes, a high shimmer under the brand
reveal and a long atmospheric tail. 48 kHz, stereo, 24-bit WAV.
"""
import sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
DUR = float(sys.argv[2]) if len(sys.argv) > 2 else 28.0
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(7)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, "low", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, "high", fs=SR, output="sos"), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)


def env(start, attack, hold, release):
    e = np.zeros(N)
    a0, a1 = int(start * SR), int((start + attack) * SR)
    h1 = int((start + attack + hold) * SR)
    r1 = int((start + attack + hold + release) * SR)
    a1, h1, r1 = min(a1, N), min(h1, N), min(r1, N)
    if a1 > a0:
        e[a0:a1] = np.linspace(0, 1, a1 - a0) ** 2
    e[a1:h1] = 1
    if r1 > h1:
        e[h1:r1] = np.linspace(1, 0, r1 - h1) ** 1.5
    return e


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def pad_voice(freq, detune=0.12):
    """Soft detuned saw stack, low-passed: a warm pad note."""
    out = np.zeros(N)
    for d in (-detune, 0, detune):
        f = freq * 2 ** (d / 12)
        ph = rng.random()
        saw = 2 * ((t * f + ph) % 1) - 1
        out += saw
    return out / 3


# chord changes (seconds) and MIDI notes
# scene cues (seconds in the final edit): terrain rises, orbit, tools, brand
CUE_RISE, CUE_ORBIT, CUE_TOOLS, CUE_BRAND = 4.0, 8.2, 13.7, 20.3

CHORDS = [
    (0.0, [50, 57, 64, 65, 69]),        # Dm(add9)
    (CUE_ORBIT, [46, 53, 62, 65, 69]),  # Bbmaj7
    (CUE_TOOLS, [53, 60, 64, 67, 72]),  # Fmaj(add9)
    (CUE_BRAND, [48, 55, 62, 65, 67]),  # Csus4 add9 → resolves in the tail
]

pad = np.zeros(N)
for i, (start, notes) in enumerate(CHORDS):
    end = CHORDS[i + 1][0] if i + 1 < len(CHORDS) else DUR
    e = env(start - 0.6 if i else 0, 1.6, max(0.1, end - start - 0.4), 2.5)
    for nn in notes:
        pad += pad_voice(midi(nn)) * e * 0.16
pad = lp(pad, 1800)
# slow filter "breathing"
breath = 0.75 + 0.25 * np.sin(2 * np.pi * t / 6.5)
pad *= breath

# sub drone on D, swelling into the terrain reveal and the ending
drone = (np.sin(2 * np.pi * midi(38) * t) + 0.35 * np.sin(2 * np.pi * midi(26) * t)) * (0.10 + 0.08 * env(CUE_RISE - 0.6, 1.2, 10, 6))

# impact at the map → terrain transformation (≈ 3.2 s): sine drop + filtered noise, restrained
def impact(at, gain=0.55):
    s = int(at * SR)
    L = int(2.8 * SR)
    tt = np.arange(L) / SR
    body = np.sin(2 * np.pi * (55 * np.exp(-tt * 1.8) + 32) * tt) * np.exp(-tt * 2.2)
    noise = lp(rng.standard_normal(L), 900) * np.exp(-tt * 5) * 0.35
    x = np.zeros(N)
    e = min(N, s + L)
    x[s:e] = (body + noise)[: e - s] * gain
    return x

# soft whoosh: band-passed noise with a rising then falling sweep
def whoosh(at, length=1.2, gain=0.22):
    s = int((at - length * 0.7) * SR)
    L = int(length * SR)
    noise = rng.standard_normal(L)
    out = np.zeros(L)
    seg = 8
    for k in range(seg):
        a, b = k * L // seg, (k + 1) * L // seg
        f = 400 + 2600 * np.sin(np.pi * (k + 0.5) / seg)
        out[a:b] = bp(noise, f * 0.6, f * 1.4)[a:b]
    shape = np.sin(np.pi * np.linspace(0, 1, L)) ** 2
    x = np.zeros(N)
    e = min(N, s + L)
    x[max(0, s):e] = (out * shape * gain)[max(0, -s): e - s]
    return x

# shimmer under the brand reveal: high sine partials with slow tremolo
shimmer = np.zeros(N)
for m_, g in ((81, 0.05), (88, 0.035), (93, 0.025)):
    shimmer += np.sin(2 * np.pi * midi(m_) * t) * g
shimmer *= env(CUE_BRAND, 2.0, 3.0, 3.0) * (0.6 + 0.4 * np.sin(2 * np.pi * t * 0.7))

# soft pulse (felt piano-like plucks) in the tools section, 92 bpm eighths
pluck = np.zeros(N)
beat = 60 / 92 / 2
for k, at in enumerate(np.arange(CUE_TOOLS, CUE_BRAND, beat)):
    s = int(at * SR)
    L = int(0.6 * SR)
    tt = np.arange(L) / SR
    note = [72, 76, 79, 76][k % 4]
    tone = (np.sin(2 * np.pi * midi(note) * tt) + 0.3 * np.sin(4 * np.pi * midi(note) * tt)) * np.exp(-tt * 7)
    e = min(N, s + L)
    pluck[s:e] += tone[: e - s] * 0.06

mono = pad + drone + impact(CUE_RISE) + whoosh(CUE_RISE, 1.4, 0.18) + whoosh(CUE_ORBIT, 1.0, 0.12) + whoosh(CUE_TOOLS, 1.0, 0.14) + whoosh(CUE_BRAND, 1.6, 0.2) + shimmer + pluck

# stereo: small delays + decorrelated reverb
def reverb(x, seconds=3.2, seed=1):
    r = np.random.default_rng(seed)
    L = int(seconds * SR)
    ir = r.standard_normal(L) * np.exp(-np.arange(L) / SR * 3.0 / seconds * 2.2)
    ir = lp(ir, 5000)
    ir /= np.sqrt(np.sum(ir ** 2))
    return fftconvolve(x, ir)[: len(x)]

wet_l, wet_r = reverb(mono, seed=1), reverb(mono, seed=2)
left = mono * 0.8 + wet_l * 0.45
right = np.roll(mono, int(0.004 * SR)) * 0.8 + wet_r * 0.45
st = np.stack([left, right], axis=1)
st = hp(st.T, 28).T

# fade in/out and normalise to −1 dBFS peak (loudness is set in the mix: about −14 LUFS)
fade = np.ones(N)
fade[: int(0.4 * SR)] = np.linspace(0, 1, int(0.4 * SR))
fade[-int(2.5 * SR):] = np.linspace(1, 0, int(2.5 * SR)) ** 1.6
st *= fade[:, None]
st /= np.max(np.abs(st)) / 10 ** (-1 / 20)
wavfile.write(sys.argv[1], SR, (st * (2 ** 31 - 1)).astype(np.int32))
print("wrote", sys.argv[1], f"{DUR:.1f}s")
