from __future__ import annotations

from pathlib import Path
import random
from pydub import AudioSegment
from pydub.effects import low_pass_filter


def generate_ambient_loop(
    source_tracks_dir: Path,
    out_path: Path,
    mood: str = "dreamy",
    target_ms: int = 45_000,
) -> None:
    """
    Generates a smooth, loop-friendly ambience track from your own source tracks.
    - No ML, no external downloads
    - Designed for "aura / magical / glassy" vibe
    - Exports MP3 to out_path
    """
    tracks = sorted(source_tracks_dir.glob("*.mp3"))
    if not tracks:
        raise RuntimeError("No mp3 files found in backend/assets/source_tracks")

    # pick sources and build an ambient bed
    chosen = random.sample(tracks, k=min(2, len(tracks)))
    beds: list[AudioSegment] = []

    for p in chosen:
        a = AudioSegment.from_file(p)

        # length
        if len(a) < target_ms + 5000:
            a = a * (target_ms // max(1, len(a)) + 2)

        # Choose a slice and soften it
        start = random.randint(0, max(0, len(a) - (target_ms + 2000)))
        seg = a[start : start + target_ms]

        # ambience is quieter, darker, smoother
        seg = seg - 12  # lower volume
        seg = low_pass_filter(seg, 2600 if mood in ("calm", "sad") else 3200)

        # Fade edges 
        seg = seg.fade_in(1800).fade_out(1800)

        beds.append(seg)

    bed = beds[0]
    if len(beds) > 1:
        # Overlay a second layer 
        overlay = beds[1]
        shift_ms = 900
        overlay = AudioSegment.silent(duration=shift_ms) + overlay
        overlay = overlay[: len(bed)]
        overlay = overlay - 6
        bed = bed.overlay(overlay)

    # subtle shimmer
    shimmer = bed._spawn(bed.raw_data, overrides={"frame_rate": int(bed.frame_rate * 1.05)}).set_frame_rate(bed.frame_rate)
    shimmer = low_pass_filter(shimmer, 5200) - 20
    bed = bed.overlay(shimmer)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    bed.export(out_path, format="mp3")
