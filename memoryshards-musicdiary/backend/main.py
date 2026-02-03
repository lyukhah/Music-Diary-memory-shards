from __future__ import annotations
from audio_generator import generate_shard_audio
from ambience_generator import generate_ambient_loop

import hashlib
import json
import math
import random
import time
import uuid
from pathlib import Path
from typing import List, Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from PIL import Image, ImageDraw, ImageFilter

# -----------------------------
# App
# -----------------------------
app = FastAPI(title="Music Shards Backend", version="0.3.1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -----------------------------
# Paths
# -----------------------------
BASE_DIR = Path(__file__).resolve().parent
SHARDS_DIR = BASE_DIR / "shards"
TRACKS_DIR = BASE_DIR / "assets" / "source_tracks"
AMBIENCE_DIR = BASE_DIR / "assets" / "ambience"
AMBIENCE_DIR.mkdir(parents=True, exist_ok=True)

SHARDS_DIR.mkdir(parents=True, exist_ok=True)

# -----------------------------
# Models
# -----------------------------
Mood = Literal["calm", "sad", "dreamy", "energetic"]


class CreateShardRequest(BaseModel):
    diaryText: str
    mood: Mood


class MemoryShard(BaseModel):
    id: str
    timestamp: int
    imageUrl: str
    diaryText: str
    audioUrl: str
    mood: Mood
    vibeColor: str


# -----------------------------
# Helpers
# -----------------------------
def vibe_color(mood: str) -> str:
    return {
        "dreamy": "#a78bfa",
        "calm": "#60a5fa",
        "sad": "#94a3b8",
        "energetic": "#f59e0b",
    }.get(mood, "#ffffff")


def pick_track() -> Path:
    tracks = sorted(TRACKS_DIR.glob("*.mp3"))
    if not tracks:
        raise RuntimeError(
            "No source tracks found in backend/assets/source_tracks. "
            "Put a few .mp3 files there (copyright-safe)."
        )
    return random.choice(tracks)


def _seed_from_text(text: str, mood: str) -> int:
    s = (mood + "|" + (text or "")).encode("utf-8")
    h = hashlib.sha256(s).hexdigest()
    return int(h[:8], 16)


def _palette_for_mood(mood: str):
    mood = (mood or "").lower()
    # (bg1, bg2, glow)
    if mood == "sad":
        return (10, 16, 34), (34, 18, 64), (120, 160, 255)
    if mood == "dreamy":
        return (18, 10, 34), (52, 18, 90), (255, 170, 240)
    if mood == "energetic":
        return (14, 18, 18), (40, 18, 80), (255, 210, 120)
    return (8, 14, 24), (18, 38, 70), (140, 255, 240)


def make_cover(shard_dir: Path, mood: str, diary_text: str) -> None:
    """Generate a glass/aura shard cover PNG locally (deterministic by text+mood)."""
    size = 768
    rng = random.Random(_seed_from_text(diary_text, mood))
    bg1, bg2, glow = _palette_for_mood(mood)

    img = Image.new("RGB", (size, size), bg1)
    px = img.load()

    # gradient + aura lift
    for y in range(size):
        t = y / (size - 1)
        r = int(bg1[0] * (1 - t) + bg2[0] * t)
        g = int(bg1[1] * (1 - t) + bg2[1] * t)
        b = int(bg1[2] * (1 - t) + bg2[2] * t)
        for x in range(size):
            dx = (x - size * 0.5) / size
            dy = (y - size * 0.45) / size
            rad = math.sqrt(dx * dx + dy * dy)
            lift = max(0.0, 0.18 - rad) * 180
            px[x, y] = (min(255, r + int(lift)), min(255, g + int(lift)), min(255, b + int(lift)))

    draw = ImageDraw.Draw(img, "RGBA")

    # glow blobs
    for _ in range(8):
        cx = rng.randint(int(size * 0.15), int(size * 0.85))
        cy = rng.randint(int(size * 0.10), int(size * 0.90))
        rr = rng.randint(int(size * 0.12), int(size * 0.28))
        draw.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=(glow[0], glow[1], glow[2], rng.randint(18, 45)))

    img = img.filter(ImageFilter.GaussianBlur(2.0))
    draw = ImageDraw.Draw(img, "RGBA")

    # glass shards polygons
    shard_count = 10 if mood in ("dreamy", "sad") else 14 if mood == "energetic" else 12
    for _ in range(shard_count):
        cx = rng.uniform(size * 0.25, size * 0.75)
        cy = rng.uniform(size * 0.22, size * 0.78)
        radius = rng.uniform(size * 0.10, size * 0.30)
        n = rng.randint(3, 6)
        base_angle = rng.uniform(0, math.pi * 2)

        pts = []
        for k in range(n):
            ang = base_angle + (k / n) * math.pi * 2 + rng.uniform(-0.25, 0.25)
            rr = radius * rng.uniform(0.45, 1.0)
            pts.append((cx + math.cos(ang) * rr, cy + math.sin(ang) * rr))

        draw.polygon(pts, fill=(glow[0], glow[1], glow[2], rng.randint(26, 60)))
        draw.line(pts + [pts[0]], fill=(255, 255, 255, rng.randint(40, 90)), width=2)

    img.save(shard_dir / "cover.png", format="PNG")


def shard_dir_to_model(shard_dir: Path) -> MemoryShard:
    meta_path = shard_dir / "meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    return MemoryShard(**meta)


# -----------------------------
# Routes
# -----------------------------
@app.get("/health")
def health():
    return {"ok": True}

@app.post("/api/ambience")
def create_ambience():
    out = AMBIENCE_DIR / "ambience.mp3"
    generate_ambient_loop(
        source_tracks_dir=TRACKS_DIR,
        out_path=out,
        mood="dreamy",
        target_ms=45_000,
    )
    return {"url": "/ambience/ambience.mp3"}

@app.get("/api/shards", response_model=List[MemoryShard])
def list_shards():
    shards: List[MemoryShard] = []
    for d in sorted(SHARDS_DIR.glob("*"), key=lambda p: p.stat().st_mtime, reverse=True):
        if d.is_dir() and (d / "meta.json").exists():
            try:
                shards.append(shard_dir_to_model(d))
            except Exception:
                continue
    return shards


@app.post("/api/shards", response_model=MemoryShard)
def create_shard(req: CreateShardRequest):
    text = req.diaryText.strip()
    if len(text) < 20:
        raise HTTPException(status_code=400, detail="Diary entry must be at least 20 characters.")

    shard_id = uuid.uuid4().hex[:12]
    shard_dir = SHARDS_DIR / shard_id
    shard_dir.mkdir(parents=True, exist_ok=True)

    # generate unique shard audio from user's tracks
    generate_shard_audio(
        source_tracks_dir=TRACKS_DIR,
        output_path=shard_dir / "audio.mp3",
        mood=req.mood,
        diary_text=text,
        debug_params_out=shard_dir / "audio_params.json",
    )

    # generated cover
    make_cover(shard_dir, req.mood, text)

    shard = {
        "id": shard_id,
        "timestamp": int(time.time()),
        "imageUrl": f"/shards/{shard_id}/cover.png",
        "diaryText": text,
        "audioUrl": f"/shards/{shard_id}/audio.mp3",
        "mood": req.mood,
        "vibeColor": vibe_color(req.mood),
    }
    (shard_dir / "meta.json").write_text(
        json.dumps(shard, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return MemoryShard(**shard)


@app.delete("/api/shards/{shard_id}")
def delete_shard(shard_id: str):
    shard_dir = SHARDS_DIR / shard_id
    if not shard_dir.exists():
        return {"ok": True}

    for p in shard_dir.glob("*"):
        try:
            p.unlink()
        except Exception:
            pass
    try:
        shard_dir.rmdir()
    except Exception:
        pass
    return {"ok": True}


# shard files (audio + covers)
app.mount("/shards", StaticFiles(directory=str(SHARDS_DIR)), name="shards")
app.mount("/ambience", StaticFiles(directory=str(AMBIENCE_DIR)), name="ambience")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
