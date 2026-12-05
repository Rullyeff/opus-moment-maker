import { useEffect, useRef, useState, type RefObject } from "react";
import { clipAudioTime, type ClipAudioMode } from "@/lib/clip-audio";
import { Button } from "@/components/ui/button";
import { Play, Pause, Volume2 } from "lucide-react";

export function ClipAudioPreview({ src, videoRef, start = 0, mode = "loop" }: { src: string; videoRef: RefObject<HTMLVideoElement | null>; start?: number; mode?: ClipAudioMode }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  useEffect(() => {
    const video = videoRef.current;
    const audio = audioRef.current;
    if (!video || !audio) return;
    let frame = 0;
    let waiting = false;
    const sync = (force = false) => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const time = clipAudioTime(video.currentTime, start, audio.duration, mode);
        if (force || Math.abs(audio.currentTime - time) > 0.06) audio.currentTime = time;
      }
      audio.playbackRate = video.playbackRate;
    };
    const play = () => {
      waiting = false;
      document.querySelectorAll("video").forEach((other) => { if (other !== video) other.pause(); });
      sync(true);
      setPlaying(true);
      if (mode !== "timeline" || video.currentTime < audio.duration) void audio.play().catch(() => undefined);
    };
    const pause = () => { audio.pause(); setPlaying(false); sync(true); };
    const stall = () => { waiting = true; audio.pause(); };
    const seek = () => { audio.pause(); sync(true); };
    const seeked = () => { sync(true); if (!video.paused && !waiting) play(); };
    const update = () => { sync(); };
    const tick = () => {
      if (!video.paused && !video.seeking && !waiting) sync();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    video.addEventListener("timeupdate", update);
    video.addEventListener("ratechange", update);
    video.addEventListener("seeking", seek);
    video.addEventListener("seeked", seeked);
    video.addEventListener("playing", play);
    video.addEventListener("waiting", stall);
    video.addEventListener("pause", pause);
    video.addEventListener("ended", pause);
    audio.addEventListener("loadedmetadata", seeked);
    if (!video.paused && video.readyState >= 3) play();
    return () => {
      cancelAnimationFrame(frame);
      audio.pause();
      video.removeEventListener("timeupdate", update);
      video.removeEventListener("ratechange", update);
      video.removeEventListener("seeking", seek);
      video.removeEventListener("seeked", seeked);
      video.removeEventListener("playing", play);
      video.removeEventListener("waiting", stall);
      video.removeEventListener("pause", pause);
      video.removeEventListener("ended", pause);
      audio.removeEventListener("loadedmetadata", seeked);
    };
  }, [src, start, videoRef, mode]);
  return <div className="flex items-center gap-3">
    <audio ref={audioRef} src={src} loop={mode === "loop"} preload="auto" aria-label="Pratinjau audio pengganti" />
    <Button variant="outline" size="icon" aria-label={playing ? "Jeda video dan audio" : "Putar video dan audio"} title={playing ? "Jeda video dan audio" : "Putar video dan audio"}
      onClick={() => { const video = videoRef.current; if (!video) return; if (video.paused) void video.play().catch(() => undefined); else video.pause(); }}>
      {playing ? <Pause /> : <Play />}
    </Button>
    <Volume2 className="size-4 shrink-0 text-muted-foreground" />
    <input type="range" min={0} max={1} step={0.01} value={volume} aria-label="Volume audio pengganti" className="min-w-0 flex-1 accent-primary"
      onChange={(event) => { const value = Number(event.target.value); setVolume(value); if (audioRef.current) audioRef.current.volume = value; }} />
  </div>;
}