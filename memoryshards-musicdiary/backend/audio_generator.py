from __future__ import annotations

from pathlib import Path
import random
import re
import json
from typing import Dict, Tuple, Optional

from pydub import AudioSegment
from pydub.effects import low_pass_filter


# -----------------------------
# Mood presets (baseline)
# -----------------------------
MOOD_BASE: Dict[str, Dict] = {
    "calm":      {"low": 2400, "segments": 6, "stretch": (0.96, 1.04), "gain": -3},
    "sad":       {"low": 1600, "segments": 5, "stretch": (0.92, 1.00), "gain": -4},
    "dreamy":    {"low": 3400, "segments": 7, "stretch": (0.88, 1.08), "gain": -2},
    "energetic": {"low": 5600, "segments": 8, "stretch": (1.00, 1.18), "gain":  0},
}


# -----------------------------
# Text feature extraction
# -----------------------------
def _simple_text_features(text: str) -> Dict[str, float]:
    t = (text or "").strip().lower()
    if not t:
        return {"energy": 0.4, "calm": 0.4, "sad": 0.2, "dreamy": 0.3, "length": 0.0}

    words = re.findall(r"[a-zA-Z']+", t)
    n = max(1, len(words))

    energetic_words = {
        "excited","happy","hype","fast","run","party","dance","fun","joy","win","bright","alive","fire",
        "crazy","laugh","scream","rush","energy","wild","hyped","lit","intense"
    }
    calm_words = {
        "calm","peace","quiet","soft","slow","breathe","gentle","rest","relax","still","safe","warm",
        "sleep","serene","easy","okay"
    }
    sad_words = {
        "sad","cry","lonely","empty","miss","hurt","pain","tired","depressed","down","broken","loss",
        "grief","regret","hopeless","heavy"
    }
    dreamy_words = {
        "dream","dreamy","float","moon","star","magic","mystic","glow","fog","mist","glass","ocean",
        "sky","angel","幻想","梦","softly","shimmer"
    }

    e = sum(1 for w in words if w in energetic_words) / n
    c = sum(1 for w in words if w in calm_words) / n
    s = sum(1 for w in words if w in sad_words) / n
    d = sum(1 for w in words if w in dreamy_words) / n

    exclaim = t.count("!")
    dots = t.count("...") + t.count("..")
    emoji = len(re.findall(r"[\U0001F300-\U0001FAFF]", text))

    energy_boost = min(0.35, (exclaim * 0.06) + (emoji * 0.03))
    dreamy_boost = min(0.25, dots * 0.08)

    length_norm = min(1.0, len(t) / 400.0)

    energy = min(1.0, 0.25 + e + energy_boost)
    calm = min(1.0, 0.20 + c)
    sad = min(1.0, 0.15 + s)
    dreamy = min(1.0, 0.15 + d + dreamy_boost)

    return {"energy": energy, "calm": calm, "sad": sad, "dreamy": dreamy, "length": length_norm}


def _params_from_text_and_mood(mood: str, diary_text: str) -> Dict:
    mood = (mood or "calm").lower()
    base = MOOD_BASE.get(mood, MOOD_BASE["calm"]).copy()
    feat = _simple_text_features(diary_text)

    # segments / density
    seg_bonus = int(round(feat["energy"] * 3.0))  # 0..3
    segments = max(4, min(12, base["segments"] + seg_bonus))

    # chunk length
    chunk_ms = int(650 + (feat["calm"] * 900) + (feat["length"] * 650) - (feat["energy"] * 450))
    chunk_ms = max(450, min(2400, chunk_ms))

    # crossfade
    crossfade_ms = int(110 + feat["dreamy"] * 240 + feat["calm"] * 120 - feat["energy"] * 160)
    crossfade_ms = max(50, min(420, crossfade_ms))

    # lowpass cutoff
    low = int(base["low"] + feat["energy"] * 1400 + feat["dreamy"] * 900 - feat["sad"] * 1100)
    low = max(900, min(7200, low))

    # layers
    layers = 1
    if feat["dreamy"] > 0.55 or feat["energy"] > 0.65:
        layers = 2
    if feat["dreamy"] > 0.75 and feat["energy"] > 0.55:
        layers = 3
    layers = max(1, min(3, layers))

    # subtle shimmer (dreamy)
    shimmer = 0.0
    if mood == "dreamy":
        shimmer = min(1.0, 0.35 + feat["dreamy"] * 0.75)

    # stereo width
    width = 0.0
    if mood in ("calm", "dreamy"):
        width = min(1.0, 0.25 + feat["dreamy"] * 0.8 + feat["calm"] * 0.3)
    if mood == "sad":
        width = min(0.4, 0.15 + feat["calm"] * 0.25)

    # target loudness
    target_dbfs = -18.5 + (feat["energy"] * 3.0) - (feat["sad"] * 2.0) - (feat["calm"] * 1.5)

    # stretch range tweak
    lo, hi = base["stretch"]
    if feat["dreamy"] > 0.5:
        lo = max(0.84, lo - 0.05)
        hi = min(1.22, hi + 0.06)

    return {
        "mood": mood,
        "features": feat,
        "segments": segments,
        "chunk_ms": chunk_ms,
        "crossfade_ms": crossfade_ms,
        "lowpass_hz": low,
        "layers": layers,
        "stretch": (lo, hi),
        "target_dbfs": target_dbfs,
        "gain": base.get("gain", 0),
        "stereo_width": width,
        "shimmer": shimmer,
    }


# -----------------------------
# Audio FX helpers
# -----------------------------
def _stereo_widen(seg: AudioSegment, amount: float) -> AudioSegment:
    """
    Very light stereo widening without extra deps:
    - delay right channel by a few ms + slight gain difference
    """
    amount = max(0.0, min(1.0, amount))
    if amount <= 0.01:
        return seg

    if seg.channels == 1:
        seg = seg.set_channels(2)

    left, right = seg.split_to_mono()
    delay_ms = int(2 + amount * 10)  # 2..12 ms
    right_delayed = AudioSegment.silent(duration=delay_ms) + right
    right_delayed = right_delayed[: len(left)]

    # tiny level difference
    left = left + (amount * 0.4)
    right_delayed = right_delayed - (amount * 0.4)

    return AudioSegment.from_mono_audiosegments(left, right_delayed)


def _shimmer_layer(seg: AudioSegment, amount: float) -> AudioSegment:
    """
    Create a soft 'glassy' shimmer:
    - take a copy
    - low volume
    - slightly faster playback (frame-rate trick)
    - heavily lowpassed so it's airy, not harsh
    """
    amount = max(0.0, min(1.0, amount))
    if amount <= 0.05:
        return seg

    # copy + speed up a bit
    shimmer = seg
    new_rate = int(shimmer.frame_rate * (1.02 + 0.06 * amount))
    shimmer = shimmer._spawn(shimmer.raw_data, overrides={"frame_rate": new_rate}).set_frame_rate(seg.frame_rate)

    # make it quiet + airy
    shimmer = low_pass_filter(shimmer, 5200)
    shimmer = shimmer - (16 + 10 * (1 - amount))  # -26..-16 dB

    # overlay and return
    return seg.overlay(shimmer)


# -----------------------------
# Main generator
# -----------------------------
def generate_shard_audio(
    source_tracks_dir: Path,
    output_path: Path,
    mood: str,
    diary_text: str = "",
    target_duration_ms: int = 60_000,
    debug_params_out: Optional[Path] = None,
):
    tracks = list(source_tracks_dir.glob("*.mp3"))
    if not tracks:
        raise RuntimeError("No source tracks found in backend/assets/source_tracks")

    params = _params_from_text_and_mood(mood, diary_text)

    # log params (optional, good for assessment evidence)
    if debug_params_out is not None:
        try:
            debug_params_out.write_text(json.dumps(params, ensure_ascii=False, indent=2), encoding="utf-8")
        except Exception:
            pass

    k = min(max(1, params["layers"]), len(tracks))
    chosen = random.sample(tracks, k=k)

    pieces: list[AudioSegment] = []

    for track_path in chosen:
        audio = AudioSegment.from_file(track_path)  # mp3 via ffmpeg
        if len(audio) < 1200:
            continue

        audio = audio + params["gain"]

        max_start = max(0, len(audio) - params["chunk_ms"])
        for _ in range(params["segments"]):
            start = random.randint(0, max_start) if max_start > 0 else 0
            end = min(len(audio), start + params["chunk_ms"])
            if end <= start:
                continue

            chunk = audio[start:end]
            if len(chunk) < 180:
                continue

            # stretch
            stretch = random.uniform(*params["stretch"])
            new_rate = max(8000, int(chunk.frame_rate * stretch))
            chunk = chunk._spawn(chunk.raw_data, overrides={"frame_rate": new_rate}).set_frame_rate(audio.frame_rate)

            if len(chunk) < 180:
                continue

            chunk = low_pass_filter(chunk, params["lowpass_hz"])
            pieces.append(chunk)

    if not pieces:
        fallback = AudioSegment.from_file(random.choice(tracks))
        fallback = (fallback + params["gain"])[:target_duration_ms]
        fallback.export(output_path, format="mp3")
        return

    random.shuffle(pieces)

    output = AudioSegment.silent(duration=0)
    for p in pieces:
        if len(output) == 0:
            output = p
        else:
            cf = min(params["crossfade_ms"], len(p), len(output))
            output = output.append(p, crossfade=cf)

        if len(output) >= target_duration_ms:
            break

    output = output[:target_duration_ms]

    # dreamy shimmer + stereo widen
    output = _shimmer_layer(output, params["shimmer"])
    output = _stereo_widen(output, params["stereo_width"])

    # loudness normalization (gentle clamp)
    if output.dBFS != float("-inf"):
        delta = params["target_dbfs"] - output.dBFS
        delta = max(-8.0, min(8.0, delta))
        output = output + delta

    output.export(output_path, format="mp3")

