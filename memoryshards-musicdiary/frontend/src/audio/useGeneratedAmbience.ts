import { useEffect, useRef } from "react";

export function useGeneratedAmbience(
  mood: string,
  enabled: boolean,
  volume: number,
  duck: boolean = false
) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

  // can swap URLs if want to change 
  const AMBIENCE_URL = "http://localhost:8000/ambience/ambience.mp3";

  // Create/cleanup audio element
  useEffect(() => {
    if (!enabled) return;

    const audio = new Audio(AMBIENCE_URL);
    audio.loop = true;
    audio.preload = "auto";
    audio.crossOrigin = "anonymous"; 
    audioRef.current = audio;

    const play = async () => {
      try {
        await audio.play();
      } catch (e) {
        // Autoplay blocked until user interacts with the page.
        console.warn("Ambience autoplay blocked:", e);
      }
    };
    play();

    return () => {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {}
      audioRef.current = null;
    };
  }, [enabled]);

  // update volume / ducking
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const target = clamp01(volume) * (duck ? 0 : 1);
    audio.volume = target;
  }, [volume, duck]);

  
  useEffect(() => {
    // might use later
    void mood;
  }, [mood]);
}
