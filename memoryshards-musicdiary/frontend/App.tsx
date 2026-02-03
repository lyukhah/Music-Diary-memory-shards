import React, { useEffect, useMemo, useRef, useState } from "react";
import { Layout } from "./components/Layout";
import { DiaryCreator } from "./components/DiaryCreator";
import { ParticleImage } from "./components/ParticleImage";
import { MemoryShard } from "./types";
import { Plus, Trash2, ChevronLeft } from "lucide-react";

const API_BASE = "http://localhost:8000";

type ViewState = "gallery" | "creator" | "shard-detail";

const App: React.FC = () => {
  const [view, setView] = useState<ViewState>("gallery");
  const [shards, setShards] = useState<MemoryShard[]>([]);
  const [activeShard, setActiveShard] = useState<MemoryShard | null>(null);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const newestRef = useRef<HTMLButtonElement | null>(null);

  const refresh = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/shards`);
      const data = await res.json();
      setShards(data);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  // Oldest on the left, newest on the right 
  const shardsSortedOldestToNewest = useMemo(() => {
    return [...shards].sort((a, b) => a.timestamp - b.timestamp);
  }, [shards]);

  // new shards when created
  useEffect(() => {
    if (view !== "gallery") return;
    // allow layout to paint first
    const t = window.setTimeout(() => {
      newestRef.current?.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }, 80);
    return () => window.clearTimeout(t);
  }, [view, shardsSortedOldestToNewest.length]);

  const saveShard = (shard: MemoryShard) => {
    // add to local list and return to gallery
    setShards((prev) => [shard, ...prev]);
    setActiveShard(null);
    setView("gallery");
  };

  const deleteShard = async (id: string) => {
    try {
      await fetch(`${API_BASE}/api/shards/${id}`, { method: "DELETE" });
    } catch (e) {
      console.error(e);
    }
    setShards((prev) => prev.filter((s) => s.id !== id));
    if (activeShard?.id === id) {
      (window as any).stopShardAudio?.();
      setActiveShard(null);
      setView("gallery");
    }
  };

  const openCreator = () => setView("creator");

  const enterShard = (shard: MemoryShard) => {
    setActiveShard(shard);
    setView("shard-detail");
    (window as any).playShardAudio?.(`${API_BASE}${shard.audioUrl}`);
  };

  const goBack = () => {
    setActiveShard(null);
    setView("gallery");
    (window as any).stopShardAudio?.();
  };

  // mouse wheel scroll horizontal 
  const onWheelHorizontal = (e: React.WheelEvent) => {
    const el = scrollerRef.current;
    if (!el) return;
    // improves mouse wheel
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  };

  return (
    <Layout hideVolume={view === "creator"} enableAmbience={view === "gallery" && !activeShard}>
      {/* Gallery */}
      {view === "gallery" && (
        <>
          {/* Front page title (kept) */}
          <div className="fixed top-10 left-10 z-[1000]">
            <div className="text-[12px] uppercase tracking-[0.55em] text-white/50 mb-3">
              Memory Archive
            </div>
            <div className="text-[46px] font-semibold tracking-tight text-white/95 leading-none">
              Memory Shards ᯓ‎♪
            </div>
            <div className="mt-4 text-white/55 max-w-[560px] text-[16px] leading-relaxed">
              Swipe left/right to browse. Click a shard to relive it. 🎧
            </div>
          </div>

          {/* Horizontal swipe gallery */}
          <div className="fixed inset-0">
            <div
              ref={scrollerRef}
              onWheel={onWheelHorizontal}
              className="h-full w-full overflow-x-auto overflow-y-hidden flex items-center px-[18vw] gap-14 snap-x snap-mandatory"
              style={{
                WebkitOverflowScrolling: "touch",
                scrollbarWidth: "none",
              }}
            >
              {/* hide scrollbar (webkit) */}
              <style>{`
                .no-scrollbar::-webkit-scrollbar { display: none; }
              `}</style>

              <div className="no-scrollbar h-full w-full flex items-center gap-14">
                {shardsSortedOldestToNewest.map((s, idx) => {
                  const isNewest = idx === shardsSortedOldestToNewest.length - 1;

                  return (
                    <button
                      key={s.id}
                      ref={isNewest ? newestRef : undefined}
                      onClick={() => enterShard(s)}
                      className="snap-center bg-transparent border-0 p-0 text-left group"
                      style={{ minWidth: 320 }}
                    >
                      {/* Floating shard visual (3D effect kept) */}
                      <div className="w-[300px] h-[300px] overflow-visible drop-shadow-[0_22px_55px_rgba(0,0,0,0.45)] group-hover:scale-[1.03] transition-transform">
                        <ParticleImage
                          src={`${API_BASE}${s.imageUrl}`}
                          className="w-full h-full"
                          interactable={true}
                        />
                      </div>

                      <div className="mt-4 px-4 py-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md">
                        <div className="text-[18px] font-semibold text-white/90">
                          {new Date(s.timestamp * 1000).toLocaleDateString()}
                        </div>
                        <div className="text-[13px] text-white/60 uppercase tracking-[0.3em] mt-1">
                          {s.mood}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {shardsSortedOldestToNewest.length === 0 && (
                  <div className="text-white/40 text-lg">No shards yet. Click + to create one.</div>
                )}
              </div>
            </div>
          </div>

          {/* Create button */}
          <button
            onClick={openCreator}
            className="fixed bottom-12 right-12 z-[1000] w-16 h-16 bg-white text-black rounded-full flex items-center justify-center shadow-2xl hover:scale-110 transition-transform active:scale-95 group"
            aria-label="Create shard"
          >
            <Plus className="w-8 h-8 group-hover:rotate-90 transition-transform" />
          </button>

          <div className="fixed bottom-10 left-10 z-[1000] text-white/40 text-sm tracking-wide">
            ▶︎•၊၊||၊|။|||||။၊|။•
          </div>
        </>
      )}

      {/* Creator */}
      {view === "creator" && (
        <DiaryCreator onComplete={(shard) => saveShard(shard)} onCancel={() => setView("gallery")} />
      )}

      {/* Shard Detail */}
      {activeShard && (
        <div className="fixed inset-0 z-[900] bg-black/95 backdrop-blur-2xl animate-in fade-in duration-300">
          {/* Back button stays top-left */}
          <div className="absolute top-8 left-8 z-[910]">
            <button
              onClick={goBack}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-white/80"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </button>
          </div>

          <div className="max-w-5xl mx-auto px-8 pt-24 pb-16">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
              <div className="space-y-6">
                {/* 3D shard visual */}
                <div className="w-full aspect-square overflow-visible drop-shadow-[0_22px_55px_rgba(0,0,0,0.45)]">
                  <ParticleImage
                    src={`${API_BASE}${activeShard.imageUrl}`}
                    className="w-full h-full"
                    interactable={true}
                  />
                </div>

                {/*deletebutton*/}
                <button
                  onClick={() => deleteShard(activeShard.id)}
                  className="px-6 py-3 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 transition-all text-white/80 w-fit"
                >
                  <Trash2 className="w-4 h-4 inline-block mr-2" />
                  Delete this shard
                </button>

                <div className="text-[12px] uppercase tracking-[0.5em] text-white/60">
                  {new Date(activeShard.timestamp * 1000).toLocaleString()}
                </div>
                <div className="text-[12px] text-white/50 uppercase tracking-[0.5em]">
                  Mood: {activeShard.mood}
                </div>
              </div>

              <div className="space-y-6">
                <div className="text-3xl font-semibold tracking-tight text-white/95">
                  On this day...
                </div>

                <div className="text-xl leading-relaxed text-white/80 whitespace-pre-wrap">
                  {activeShard.diaryText}
                </div>

                <div className="text-sm text-white/40">
                  Music starts automatically when you open a shard. Exiting stops it.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
};

export default App;
