#!/usr/bin/env python3
"""Synthesise the four ambient reel loops. Nothing here uses a third-party sample, so the output is CC0.

    python scripts/audio/gen_ambient.py [--out seed/content/v7/ambient] [--no-encode]

Needs numpy. Encoding to .m4a needs ffmpeg (`-c:a aac -b:a 32k -ac 1`); without it the 16-bit WAVs are kept and the
manifest says `encoded: false` (WAV is for the emulator only: Storage rules accept audio/mp4 only).
Each loop is 24 s, mono, 32 kHz, seamless (the last 2 s are equal-power crossfaded into the start), peak -20 dBFS.
Same seed and params give byte-identical WAVs, so anyone can regenerate them. Playback gain is 0.25 on the device.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

SR = 32000
LOOP_SEC = 24
XFADE_SEC = 2
PEAK_DBFS = -20.0
SEED = 20261212

DEFAULT_OUT = Path(__file__).resolve().parents[2] / "seed" / "content" / "v7" / "ambient"


def _freq_filter(x: np.ndarray, lo: float | None, hi: float | None) -> np.ndarray:
    """Zero-phase brick-ish band filter in the frequency domain with a short raised-cosine edge (no scipy needed)."""
    spec = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    gain = np.ones_like(f)
    edge = 0.15
    if lo is not None:
        gain *= np.clip((f - lo * (1 - edge)) / (lo * 2 * edge), 0, 1)
    if hi is not None:
        gain *= np.clip((hi * (1 + edge) - f) / (hi * 2 * edge), 0, 1)
    return np.fft.irfft(spec * gain, n=len(x))


def _pink(n: int, rng: np.random.Generator) -> np.ndarray:
    white = rng.standard_normal(n)
    spec = np.fft.rfft(white)
    f = np.fft.rfftfreq(n, 1 / SR)
    f[0] = f[1]
    return np.fft.irfft(spec / np.sqrt(f), n=n)


def _slow_lfo(n: int, rate_hz: float, phase: float = 0.0) -> np.ndarray:
    t = np.arange(n) / SR
    return np.sin(2 * np.pi * rate_hz * t + phase)


def _total(n_loop: int) -> int:
    return n_loop + XFADE_SEC * SR


def soft_pad(rng: np.random.Generator) -> np.ndarray:
    n = _total(LOOP_SEC * SR)
    t = np.arange(n) / SR
    notes = [130.81, 164.81, 196.00, 246.94, 293.66]  # C3 E3 G3 B3 D4: Cmaj9
    out = np.zeros(n)
    for i, f in enumerate(notes):
        sine = np.sin(2 * np.pi * f * t + i)
        tri = 2 / np.pi * np.arcsin(np.sin(2 * np.pi * f * 1.003 * t + 2 * i))
        out += (0.7 * sine + 0.3 * tri) / (1 + 0.15 * i)
    swell = 0.75 + 0.25 * _slow_lfo(n, 0.07)  # slow tremolo and swell
    return _freq_filter(out * swell, None, 2000)


def rain_hush(rng: np.random.Generator) -> np.ndarray:
    n = _total(LOOP_SEC * SR)
    base = _freq_filter(_pink(n, rng), 300, 1200)
    drift = 0.7 + 0.2 * _slow_lfo(n, 0.05) + 0.1 * _slow_lfo(n, 0.13, 1.0)
    return base * drift


def warm_drone(rng: np.random.Generator) -> np.ndarray:
    n = _total(LOOP_SEC * SR)
    t = np.arange(n) / SR
    out = np.sin(2 * np.pi * 110.0 * t) + np.sin(2 * np.pi * 110.4 * t) + 0.1 * np.sin(2 * np.pi * 165.0 * t)
    out += 0.05 * _freq_filter(rng.standard_normal(n), None, 400)
    return out * (0.85 + 0.15 * _slow_lfo(n, 0.04))


def night_bells(rng: np.random.Generator) -> np.ndarray:
    n = _total(LOOP_SEC * SR)
    out = np.zeros(n)
    scale = [293.66, 329.63, 392.00, 440.00, 523.25, 587.33]  # D pentatonic-ish, soft register
    pos = 1.0
    while pos < LOOP_SEC + XFADE_SEC - 1:
        f = float(rng.choice(scale))
        length = int(2.5 * SR)
        tt = np.arange(length) / SR
        env = np.exp(-tt * 1.6)
        mod = np.sin(2 * np.pi * f * 2.0 * tt) * 1.2 * np.exp(-tt * 3.0)  # FM bell: decaying modulation
        hit = np.sin(2 * np.pi * f * tt + mod) * env
        a = int(pos * SR)
        out[a:a + length] += hit[: max(0, min(length, n - a))]
        pos += float(rng.uniform(3.0, 5.0))
    # feedback delay as a cheap "reverb"
    d1, d2 = int(0.31 * SR), int(0.47 * SR)
    wet = out.copy()
    for k in range(d1, n):
        wet[k] += 0.35 * wet[k - d1]
    for k in range(d2, n):
        wet[k] += 0.25 * wet[k - d2]
    return _freq_filter(wet, None, 4000)


LOOPS = {
    "soft-pad": (soft_pad, "Soft pad", "Cmaj9 sine and triangle pad, 0.07 Hz swell, low-passed at 2 kHz"),
    "rain-hush": (rain_hush, "Rain hush", "Pink noise band-passed 300-1,200 Hz with slow amplitude drift"),
    "warm-drone": (warm_drone, "Warm drone", "Detuned 110 and 110.4 Hz sines, a fifth at 10 percent, faint noise"),
    "night-bells": (night_bells, "Night bells", "Sparse D-pentatonic FM bells every 3 to 5 s with a feedback delay"),
}


def make_loop(raw: np.ndarray) -> np.ndarray:
    """Equal-power crossfade of the extra tail into the head so the loop point has no click."""
    n = LOOP_SEC * SR
    x = XFADE_SEC * SR
    ramp = np.arange(x) / x
    out = raw[:n].copy()
    out[:x] = raw[:x] * np.sin(np.pi / 2 * ramp) + raw[n:n + x] * np.cos(np.pi / 2 * ramp)
    out -= out.mean()
    peak = float(np.max(np.abs(out))) or 1.0
    return out * (10 ** (PEAK_DBFS / 20) / peak)


def write_wav(path: Path, x: np.ndarray) -> None:
    pcm = np.round(np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def encode_m4a(wav: Path, m4a: Path) -> bool:
    if shutil.which("ffmpeg") is None:
        return False
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-c:a", "aac", "-b:a", "32k", "-ac", "1", "-ar", str(SR),
                    "-movflags", "+faststart", "-map_metadata", "-1", str(m4a)], check=True)
    return True


def main(argv=None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", default=str(DEFAULT_OUT))
    p.add_argument("--no-encode", action="store_true", help="write WAVs only")
    p.add_argument("--keep-wav", action="store_true", help="keep the WAVs next to the m4a files (default: delete them when encoded)")
    args = p.parse_args(argv)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    tracks = []
    encoded_all = True
    for i, (tid, (fn, label, desc)) in enumerate(LOOPS.items()):
        rng = np.random.default_rng(SEED + i)
        loop = make_loop(fn(rng))
        wav = out / f"{tid}.wav"
        write_wav(wav, loop)
        wav_sha = hashlib.sha256(wav.read_bytes()).hexdigest()
        m4a = out / f"{tid}.m4a"
        encoded = (not args.no_encode) and encode_m4a(wav, m4a)
        encoded_all &= encoded
        if encoded and not args.keep_wav:
            wav.unlink()
        fname = m4a.name if encoded else wav.name
        tracks.append({"id": tid, "label": label, "file": fname, "contentType": "audio/mp4" if encoded else "audio/wav",
                       "bytes": (out / fname).stat().st_size, "durationSec": LOOP_SEC, "seed": SEED + i, "description": desc,
                       "wavSha256": wav_sha, "encoded": encoded})
    manifest = {
        "license": "CC0-1.0, generated by scripts/audio/gen_ambient.py (no third-party samples)",
        "params": {"sampleRate": SR, "channels": 1, "loopSeconds": LOOP_SEC, "crossfadeSeconds": XFADE_SEC, "peakDbfs": PEAK_DBFS,
                   "playbackGain": 0.25, "codec": "aac 32 kbps mono (ffmpeg)", "baseSeed": SEED},
        "encoded": encoded_all,
        "note": "m4a is what students play; WAV (encoded false) is for the emulator only. Loops are not sample-accurate gapless: AAC adds a few ms of priming at the seam, hidden by the soft level.",
        "tracks": tracks,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"out": str(out), "files": {t["file"]: t["bytes"] for t in tracks}, "total": sum(t["bytes"] for t in tracks), "encoded": encoded_all}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
