import React, { useMemo, useRef, useState } from "react";
import { MemoryShard } from "../types";
import { ParticleImage } from "./ParticleImage";

/* -----------------------
   helpers
----------------------- */
function hashSeed(str: string) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}
function mulberry32(a: number) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -----------------------
   layout generation
----------------------- */
type Pos = { x: number; y: number; rot: number; scale: number };

function generatePositions(count: number): Pos[] {
  const positions: Pos[] = [];
  const minDist = 300; // prevent overlap
  const rng = mulberry32(hashSeed("memory-shards-layout"));

  for (let i = 0; i < count; i++) {
    if (i === 0) {
      // first shard at center
      positions.push({ x: 0, y: 0, rot: 0, scale: 1.1 });
      continue;
    }

    let tries = 0;
    while (tries < 200) {
      const angle = rng() * Math.PI * 2;
      const radius = 260 + rng() * 420;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;

      const ok = positions.every(
        (p) => Math.hypot(p.x - x, p.y - y) > minDist
      );

      if (ok) {
        positions.push({
          x,
          y,
          rot: rng() * 12 - 6,
          scale: 0.9 + rng() * 0.4,
        });
        break;
      }
      tries++;
    }
  }
  return positions;
}

/* -----------------------
   component
----------------------- */
export function GalaxyGallery({
  shards,
  onOpen,
  apiBase,
}: {
  shards: MemoryShard[];
  onOpen: (s: MemoryShard) => void;
  apiBase: string;
}) {
  const [cam, setCam] = useState({ x: 0, y: 0, z: 1 });
  const drag = useRef({ on: false, sx: 0, sy: 0, cx: 0, cy: 0 });

  const positions = useMemo(
    () => generatePositions(shards.length),
    [shards.length]
  );

  const onMouseDown = (e: React.MouseEvent) => {
    drag.current.on = true;
    drag.current.sx = e.clientX;
    drag.current.sy = e.clientY;
    drag.current.cx = cam.x;
    drag.current.cy = cam.y;
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!drag.current.on) return;
    setCam((c) => ({
      ...c,
      x: drag.current.cx + (e.clientX - drag.current.sx),
      y: drag.current.cy + (e.clientY - drag.current.sy),
    }));
  };

  const endDrag = () => (drag.current.on = false);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY > 0 ? 0.92 : 1.08;
    setCam((c) => ({
      ...c,
      z: Math.max(0.4, Math.min(2.2, c.z * zoomFactor)),
    }));
  };

  return (
    <div
      className="fixed inset-0 overflow-hidden select-none cursor-grab active:cursor-grabbing"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      onWheel={onWheel}
    >
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`,
          transformOrigin: "0 0",
        }}
      >
        {shards.map((s, i) => {
          const p = positions[i];
          return (
            <button
              key={s.id}
              onClick={() => onOpen(s)}
              className="absolute bg-transparent border-0 p-0 text-left"
              style={{
                transform: `translate(${p.x}px, ${p.y}px) rotate(${p.rot}deg) scale(${p.scale})`,
              }}
            >
              <div className="w-[260px] h-[260px] overflow-visible drop-shadow-[0_22px_55px_rgba(0,0,0,0.45)]">
                <ParticleImage
                  src={`${apiBase}${s.imageUrl}`}
                  className="w-full h-full"
                  interactable
                />
              </div>

              <div className="mt-3 px-3 py-2 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                <div className="text-[18px] font-semibold text-white/90">
                  {new Date(s.timestamp * 1000).toLocaleDateString()}
                </div>
                <div className="text-[13px] text-white/60 uppercase tracking-[0.3em] mt-0.5">
                  {s.mood}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

