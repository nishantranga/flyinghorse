"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, Radio, Volume2, Wifi } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Playback = {
  active_audio_id: string | null;
  audio_name: string | null;
  audio_url: string | null;
  is_playing: boolean;
  current_position: number;
  playback_started_at: string | null;
  logo_url: string | null;
};

const initial: Playback = {
  active_audio_id: null,
  audio_name: "FLYING HORSE",
  audio_url: null,
  is_playing: false,
  current_position: 0,
  playback_started_at: null,
  logo_url: null
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "00:00";
  const value = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const secs = value % 60;
  return hours > 0
    ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function ListenPage() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<Playback>(initial);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [connected, setConnected] = useState(false);
  const [soundBlocked, setSoundBlocked] = useState(false);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let alive = true;

    const load = async () => {
      const [{ data }, { data: settings }] = await Promise.all([
        client.from("playback_state").select("*").eq("id", 1).maybeSingle(),
        client.from("site_settings").select("logo_url").eq("id", 1).maybeSingle()
      ]);
      if (alive && data) setState({ ...(data as Playback), logo_url: settings?.logo_url || null });
      if (alive) setConnected(true);
    };
    void load();

    const channel = client.channel("public-playback")
      .on("postgres_changes", { event: "*", schema: "public", table: "playback_state", filter: "id=eq.1" },
        payload => setState(previous => ({ ...(payload.new as Playback), logo_url: previous.logo_url })))
      .on("postgres_changes", { event: "*", schema: "public", table: "site_settings", filter: "id=eq.1" },
        payload => setState(previous => ({ ...previous, logo_url: (payload.new as { logo_url?: string }).logo_url || null })))
      .subscribe(status => setConnected(status === "SUBSCRIBED"));

    return () => {
      alive = false;
      void client.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !state.audio_url) return;

    const target = state.is_playing && state.playback_started_at
      ? Number(state.current_position || 0) + Math.max(0, (Date.now() - new Date(state.playback_started_at).getTime()) / 1000)
      : Number(state.current_position || 0);

    let cancelled = false;
    const sync = async () => {
      try {
        const nextSrc = new URL(state.audio_url as string, window.location.href).href;
        if (audio.src !== nextSrc) {
          setDuration(0);
          setPosition(target);
          await new Promise<void>((resolve, reject) => {
            const ready = () => { cleanup(); resolve(); };
            const failed = () => { cleanup(); reject(new Error("Audio source could not be loaded.")); };
            const cleanup = () => {
              audio.removeEventListener("canplay", ready);
              audio.removeEventListener("error", failed);
            };
            audio.addEventListener("canplay", ready, { once: true });
            audio.addEventListener("error", failed, { once: true });
            audio.src = nextSrc;
            audio.load();
          });
        }
        if (cancelled) return;
        if (Number.isFinite(target) && Math.abs(audio.currentTime - target) > 1) audio.currentTime = target;
        setPosition(Number.isFinite(audio.currentTime) ? audio.currentTime : target);
        if (state.is_playing) {
          await audio.play();
          setSoundBlocked(false);
        } else {
          audio.pause();
        }
      } catch {
        // Browsers require a user gesture before allowing audible playback in some cases.
        if (!cancelled && state.is_playing) setSoundBlocked(true);
      }
    };
    void sync();
    return () => { cancelled = true; };
  }, [state]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const audio = audioRef.current;
      if (audio && Number.isFinite(audio.currentTime)) setPosition(audio.currentTime);
    }, 500);
    return () => window.clearInterval(timer);
  }, []);


  const enableSound = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.muted = false;
      await audio.play();
      setSoundBlocked(false);
    } catch {
      setSoundBlocked(true);
    }
  };

  const progress = duration > 0 ? Math.min(100, (position / duration) * 100) : 0;

  return (
    <main className="listen-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <header className="listen-top">
        <div className="brand-mark">{state.logo_url ? <img src={state.logo_url} alt="FLYING HORSE logo" /> : <AudioLines size={21} />}</div>
        <span className="brand-name">FLYING HORSE<span> / LISTEN</span></span>
        <div className="connection"><span className={connected ? "status-dot live" : "status-dot"} />{connected ? "CONNECTED" : "CONNECTING"}</div>
      </header>

      <section className="listen-content">
        <div className="eyebrow"><span className="eyebrow-line" /> LIVE AUDIO <span className="eyebrow-line" /></div>
        <div className="visualizer-wrap">
          <div className="orbit orbit-a" /><div className="orbit orbit-b" />
          <div className="visualizer-core">
            <div className="core-glow" />
            <div className="bars" aria-label="Audio visualizer">
              {[18, 30, 43, 25, 52, 36, 62, 30, 48, 22, 55, 35, 18].map((height, index) =>
                <span key={index} style={{ height: `${height}px`, animationDelay: `${index * -0.13}s` }} />
              )}
            </div>
          </div>
        </div>
        <p className="listening-label"><span className="pulse-dot" /> {state.is_playing ? "NOW PLAYING" : "READY WHEN YOU ARE"}</p>
        <h1>{state.audio_name || "FLYING HORSE"}</h1>
        <p className="subheading">{state.audio_url ? "Your live listening session." : "The live audio channel is waiting for its next session."}</p>

        <div className="player-card">
          <div className="player-meta"><span><Radio size={14} /> LIVE SESSION</span><span>{state.is_playing ? "PLAYING" : "STANDBY"}</span></div>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
          <div className="time-row"><span>{formatTime(position)}</span><span>{formatTime(duration)}</span></div>
          <div className="player-footer"><span><Volume2 size={15} /> Immersive audio</span><span><Wifi size={15} /> Live sync</span></div>
        </div>

        {soundBlocked && state.is_playing && <button className="start-button" onClick={() => void enableSound()}><Volume2 size={17} /> ENABLE SOUND ON THIS DEVICE</button>}
        <p className="no-controls">A CONTINUOUS LISTENING EXPERIENCE <span>·</span> NO SKIP CONTROLS</p>
      </section>
      <footer className="listen-footer"><span>MADE FOR THE MOMENT</span><span>© FLYING HORSE</span></footer>
      <audio
        autoPlay
        playsInline
        ref={audioRef}
        onLoadedMetadata={event => { setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0); setPosition(event.currentTarget.currentTime); }}
        onDurationChange={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)}
        onTimeUpdate={event => setPosition(event.currentTarget.currentTime)}
        onSeeked={event => setPosition(event.currentTarget.currentTime)}
        onEnded={() => setPosition(audioRef.current?.duration || duration)}
      />
    </main>
  );
}
