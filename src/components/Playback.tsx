"use client";

import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

// A stylized scale, not a decoded audio waveform. Works with cross-origin tracks too.
const bars = Array.from({ length: 128 }, (_, i) => {
  const height = 4 + Math.round(35 * Math.abs(Math.sin(i * 0.16) * Math.cos(i * 0.04)) * (0.48 + Math.abs(Math.sin(i * 7.2)) * 0.65));
  return <rect key={i} x={i * 5} y={(48 - height) / 2} width="3" height={height} rx="1.5" />;
});

type AudioRef = RefObject<HTMLAudioElement | null>;

function Timeline({ audio, seek }: { audio: AudioRef; seek: (time: number) => void }) {
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  useEffect(() => {
    const node = audio.current!;
    function update() {
      setDuration(Number.isFinite(node.duration) ? node.duration : 0);
      setElapsed(node.currentTime || 0);
    }
    update();
    const events = ["durationchange", "timeupdate", "emptied"];
    events.forEach(event => node.addEventListener(event, update));
    return () => events.forEach(event => node.removeEventListener(event, update));
  }, [audio]);
  const progress = duration ? elapsed / duration * 100 : 0;
  return (
    <div className="timeline">
      <span>{clock(elapsed)}</span>
      <div className="wave">
        <svg viewBox="0 0 640 48" preserveAspectRatio="none" aria-hidden>{bars}</svg>
        <svg viewBox="0 0 640 48" preserveAspectRatio="none" aria-hidden style={{ clipPath: `inset(0 ${100 - progress}% 0 0)` }}>{bars}</svg>
        <input type="range" min="0" max={duration} step="0.1" value={elapsed} disabled={!duration}
          aria-label="Seek" aria-valuetext={`${clock(elapsed)} of ${clock(duration)}`}
          onChange={event => seek(Number(event.target.value))} />
      </div>
      <span>{clock(duration)}</span>
    </div>
  );
}

function Volume({ change }: { change: (value: number) => void }) {
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  function adjust(value: number) {
    change(value);
    setMuted(!value);
    setVolume(value || volume);
  }
  return (
    <div className="volume">
      <button className="icon" aria-label={muted ? "Unmute" : "Mute"} onClick={() => adjust(muted ? volume : 0)}>
        {muted ? <VolumeX /> : <Volume2 />}
      </button>
      <input type="range" aria-label="Volume" step="0.01" min="0" max="1" value={muted ? 0 : volume}
        onChange={event => adjust(Number(event.target.value))} />
    </div>
  );
}

export function usePlayback(src: string, onEnded?: () => void) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const node = audio.current;
    if (node && src && node.getAttribute("src") !== src) node.src = src;
  }, [src]);

  function play(url = src) {
    const node = audio.current;
    if (!node || !url) return;
    setFailed(false);
    // Start inside the interaction, including on mobile browsers with autoplay restrictions.
    if (node.getAttribute("src") !== url || node.error) node.src = url;
    if (node.ended) node.currentTime = 0;
    void node.play().catch(error => {
      if (error.name !== "AbortError") setFailed(true);
    });
  }

  function toggle() {
    if (audio.current?.paused) play();
    else audio.current?.pause();
  }

  function changeVolume(value: number) {
    if (!audio.current) return;
    if (value) audio.current.volume = value;
    audio.current.muted = !value;
  }

  function seek(time: number) {
    if (audio.current) audio.current.currentTime = time;
  }

  return {
    playing, play, toggle,
    element: (
      <>
        <audio ref={audio} preload="metadata"
          onPlay={event => {
            document.querySelectorAll("audio").forEach(other => { if (other !== event.currentTarget) other.pause(); });
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => { setPlaying(false); onEnded?.(); }}
          onError={() => { setPlaying(false); setFailed(true); }}
          onLoadStart={() => setFailed(false)} />
        {failed && <p role="alert" className="error">This sample couldn’t play. Try another recording.</p>}
      </>
    ),
    timeline: <Timeline audio={audio} seek={seek} />,
    volume: <Volume change={changeVolume} />,
  };
}

export function PlayButton({ playing, onClick, label }: { playing: boolean; onClick: () => void; label: string }) {
  const Icon = playing ? Pause : Play;
  return (
    <button type="button" className="play" onClick={onClick} aria-label={`${playing ? "Pause" : "Play"} ${label}`}>
      <Icon fill="currentColor" strokeWidth={1.5} />
    </button>
  );
}

export function Track({ title, src, tag, children }: { title: string; src: string; tag?: ReactNode; children?: ReactNode }) {
  const player = usePlayback(src);
  return (
    <div className={children ? "track editable" : "track"}>
      <PlayButton playing={player.playing} onClick={player.toggle} label={title} />
      <div className="track-name"><strong>{title}</strong>{tag}</div>
      {player.timeline}
      {player.volume}
      {children}
      {player.element}
    </div>
  );
}
