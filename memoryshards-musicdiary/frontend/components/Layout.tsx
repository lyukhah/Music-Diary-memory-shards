import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { useGeneratedAmbience } from "../src/audio/useGeneratedAmbience";

type Mood = "calm" | "sad" | "dreamy" | "energetic";

interface LayoutProps {
  children: React.ReactNode;
  hideVolume?: boolean;
  enableAmbience?: boolean; // only true on the gallery page
}

export const Layout: React.FC<LayoutProps> = ({ children, hideVolume = false, enableAmbience = true }) => {
  const [volume, setVolume] = useState(0.28);
  const [isMuted, setIsMuted] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const [mood, setMood] = useState<Mood>(() => (localStorage.getItem("ambience_mood") as Mood) || "dreamy");
  const [shardPlaying, setShardPlaying] = useState(false);

  const shardRef = useRef<HTMLAudioElement | null>(null);

  // Allow mood changes from anywhere in the app
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as Mood | undefined;
      if (!detail) return;
      setMood(detail);
      localStorage.setItem("ambience_mood", detail);
    };
    window.addEventListener("ambience:mood", handler as any);
    return () => window.removeEventListener("ambience:mood", handler as any);
  }, []);

  // Create shard audio element
  useEffect(() => {
    shardRef.current = new Audio();
    shardRef.current.preload = "auto";
    shardRef.current.addEventListener("ended", () => setShardPlaying(false));
    return () => {
      shardRef.current?.pause();
      shardRef.current = null;
    };
  }, []);

  // Generated ambience (WebAudio). Runs only when Layout is mounted AND enableAmbience is true.
  useGeneratedAmbience(mood, enableAmbience && isReady && !isMuted, volume, shardPlaying);

  // Keep shard audio volume in sync
  useEffect(() => {
    const v = isMuted || !isReady ? 0 : volume;
    if (shardRef.current) shardRef.current.volume = v;
  }, [volume, isMuted, isReady]);

  // Expose shard player API so App can autoplay on open + stop on close
  useEffect(() => {
    (window as any).playShardAudio = async (src: string) => {
      if (!shardRef.current) return;
      // Duck ambience by marking shard as playing
      setShardPlaying(true);
      shardRef.current.src = src;
      try {
        await shardRef.current.play();
      } catch (e) {
        console.error(e);
      }
    };

    (window as any).stopShardAudio = () => {
      if (!shardRef.current) return;
      shardRef.current.pause();
      shardRef.current.currentTime = 0;
      setShardPlaying(false);
    };
  }, []);

  // User gesture unlock (needed for autoplay + AudioContext on Safari/Chrome)
  const unlock = () => {
    if (!isReady) setIsReady(true);
    if (isMuted) setIsMuted(false);
  };

  return (
    <div
      className="min-h-screen w-full relative bg-black text-white"
      onPointerDown={unlock}
      onKeyDown={unlock as any}
      tabIndex={-1}
    >
      {!hideVolume && (
        <div className="fixed top-8 right-8 z-[1000] flex items-center gap-3">
          <button
            onClick={() => { setIsReady(true); setIsMuted((m) => !m); }}
            className="w-12 h-12 rounded-full bg-white/5 border border-white/10 backdrop-blur-md flex items-center justify-center hover:bg-white/10 transition"
            aria-label="Toggle volume"
          >
            {isMuted || !isReady ? <VolumeX className="w-5 h-5 text-white/80" /> : <Volume2 className="w-5 h-5 text-white/80" />}
          </button>

          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => { setIsReady(true); setVolume(parseFloat(e.target.value)); }}
            className="w-40 accent-white/80"
          />
        </div>
      )}

      {children}
    </div>
  );
};
