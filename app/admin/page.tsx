"use client";

import { useEffect, useState } from "react";
import { AudioLines, LogIn, Play, Rewind, SkipForward, LogOut, Menu, Upload, Trash2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Playback = {
  active_audio_id: string | null;
  audio_name: string | null;
  audio_url: string | null;
  is_playing: boolean;
  current_position: number;
  playback_started_at: string | null;
};

const emptyPlayback: Playback = {
  active_audio_id: null,
  audio_name: null,
  audio_url: null,
  is_playing: false,
  current_position: 0,
  playback_started_at: null
};

function formatClock(seconds: number) {
  const value = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const secs = value % 60;
  return hours ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}` : `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function currentPosition(p: Playback) {
  if (!p.is_playing || !p.playback_started_at) return Number(p.current_position || 0);
  return Math.max(0, Number(p.current_position || 0) +
    (Date.now() - new Date(p.playback_started_at).getTime()) / 1000);
}

export default function AdminPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [audioName, setAudioName] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [playback, setPlayback] = useState<Playback>(emptyPlayback);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Sign in to control the live audio.");
  const [recordings, setRecordings] = useState<{ name: string; created_at?: string; metadata?: { size?: number } }[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);

  useEffect(() => {
    setPosition(currentPosition(playback));
    const timer = window.setInterval(() => {
      if (playback.is_playing) setPosition(currentPosition(playback));
    }, 500);
    return () => window.clearInterval(timer);
  }, [playback]);

  const loadRecordings = async () => {
    const client = supabase;
    if (!client) return;
    const { data, error } = await client.storage.from("audio-recordings").list("", { limit: 200, sortBy: { column: "created_at", order: "desc" } });
    if (error) { setMessage("Could not load recordings: " + error.message); return; }
    setRecordings((data || []).filter(item => item.name && !item.name.endsWith("/")));
  };

  const loadPlayback = async () => {
    const client = supabase;
    if (!client) return;
    const { data, error } = await client.from("playback_state").select("*").eq("id", 1).maybeSingle();
    if (error) {
      setMessage("Could not load live audio: " + error.message);
      return;
    }
    if (data) {
      const p = data as Playback;
      setPlayback(p);
      setAudioName(p.audio_name || "");
      setAudioUrl(p.audio_url || "");
    }
  };

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setMessage("Supabase is not configured. Check the Vercel environment variables.");
      return;
    }
    let alive = true;
    client.auth.getSession().then(({ data }) => {
      if (alive && data.session) {
        setSignedIn(true);
        void loadPlayback();
        void loadRecordings();
      }
    });
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      if (alive) setSignedIn(!!session);
    });
    return () => {
      alive = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const login = async () => {
    const client = supabase;
    if (!client) {
      setMessage("Supabase is not configured. Check the Vercel environment variables.");
      return;
    }
    setBusy(true);
    const { error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      setMessage(error.message);
    } else {
      setSignedIn(true);
      setMessage("Signed in. Paste an audio URL to start the live stream.");
      await loadPlayback();
      await loadRecordings();
    }
    setBusy(false);
  };

  const savePlayback = async (patch: Partial<Playback>, successMessage: string) => {
    const client = supabase;
    if (!client) {
      setMessage("Supabase is not configured.");
      return;
    }
    setBusy(true);
    const { error } = await client.from("playback_state").upsert({
      id: 1,
      ...patch,
      updated_at: new Date().toISOString()
    });
    if (error) {
      setMessage("Could not update live audio: " + error.message);
    } else {
      setPlayback(previous => ({ ...previous, ...patch }));
      setMessage(successMessage);
    }
    setBusy(false);
  };

  const uploadRecording = async (file?: File) => {
    const client = supabase;
    if (!client || !file) return;
    if (!file.type.startsWith("audio/")) { setMessage("Please select an audio file."); return; }
    setUploading(true);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const path = `${Date.now()}-${safeName}`;
    const { error } = await client.storage.from("audio-recordings").upload(path, file, { contentType: file.type, upsert: false, cacheControl: "3600" });
    if (error) setMessage("Upload failed: " + error.message);
    else {
      const { data } = client.storage.from("audio-recordings").getPublicUrl(path);
      setAudioName(file.name.replace(/\.[^.]+$/, ""));
      setAudioUrl(data.publicUrl);
      setMessage("Upload complete. Press PLAY FOR EVERYONE to start it.");
      await loadRecordings();
    }
    setUploading(false);
  };

  const playUrl = async () => {
    if (!audioName.trim()) {
      setMessage("Enter an audio name.");
      return;
    }
    let parsed: URL;
    try {
      parsed = new URL(audioUrl.trim());
      if (parsed.protocol !== "https:") throw new Error();
    } catch {
      setMessage("Paste a valid public HTTPS direct audio URL.");
      return;
    }
    await savePlayback({
      active_audio_id: null,
      audio_name: audioName.trim(),
      audio_url: parsed.toString(),
      is_playing: true,
      current_position: 0,
      playback_started_at: new Date().toISOString()
    }, "Live audio started for everyone.");
  };

  const pause = async () => savePlayback({
    current_position: currentPosition(playback),
    is_playing: false,
    playback_started_at: null
  }, "Live audio paused for everyone.");

  const resume = async () => {
    if (!playback.audio_url) {
      setMessage("Paste an audio URL and press PLAY FOR EVERYONE first.");
      return;
    }
    await savePlayback({
      current_position: currentPosition(playback),
      is_playing: true,
      playback_started_at: new Date().toISOString()
    }, "Live audio resumed for everyone.");
  };

  const seekTo = async (value: number) => {
    if (!playback.audio_url) return;
    await savePlayback({
      current_position: Math.max(0, value),
      playback_started_at: playback.is_playing ? new Date().toISOString() : null
    }, "Playback position updated for everyone.");
  };

  const seek = async (seconds: number) => {
    if (!playback.audio_url) return;
    await savePlayback({
      current_position: Math.max(0, currentPosition(playback) + seconds),
      playback_started_at: playback.is_playing ? new Date().toISOString() : null
    }, seconds < 0 ? "Moved back 10 seconds." : "Moved forward 10 seconds.");
  };

  const deleteRecording = async (name: string) => {
    const client = supabase;
    if (!client || !window.confirm("Delete this uploaded recording permanently?")) return;
    const { error } = await client.storage.from("audio-recordings").remove([name]);
    if (error) setMessage("Delete failed: " + error.message);
    else {
      setMessage("Recording deleted from storage.");
      await loadRecordings();
    }
  };

  const signOut = async () => {
    const client = supabase;
    if (client) await client.auth.signOut();
    setSignedIn(false);
    setPassword("");
    setMessage("You have signed out.");
  };

  if (!signedIn) {
    return (
      <main className="admin-login">
        <section className="login-card">
          <div className="admin-logo"><AudioLines /></div>
          <p className="admin-kicker">FLYING HORSE / ADMIN</p>
          <h1>Live audio control</h1>
          <p className="muted">Sign in to play one audio stream for everyone.</p>
          <label>Email address
            <input value={email} onChange={e => setEmail(e.target.value)} type="email" placeholder="Admin email" />
          </label>
          <label>Password
            <input value={password} onChange={e => setPassword(e.target.value)} type="password" placeholder="Password" />
          </label>
          <button className="primary-button full" disabled={busy} onClick={() => void login()}>
            <LogIn size={16} /> {busy ? "Signing in..." : "SIGN IN"}
          </button>
          <p className="helper">{message}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-login">
      <section className="login-card" style={{ width: "min(680px, 94vw)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div className="admin-logo"><AudioLines /></div>
          <button className="secondary-button" onClick={() => void signOut()}><LogOut size={14} /> Sign out</button>
        </div>
        <p className="admin-kicker">FLYING HORSE / LIVE CONTROL</p>
        <h1>Play audio for everyone.</h1>
        <p className="muted">Upload a recording or use a public direct audio URL.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "18px 0" }}>
          <label className="secondary-button upload-button" style={{ margin: 0 }}><Upload size={15} /> {uploading ? "UPLOADING..." : "UPLOAD RECORDING"}<input type="file" accept="audio/*" disabled={uploading || busy} onChange={event => { void uploadRecording(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
          <button className="secondary-button" onClick={() => { setLibraryOpen(value => !value); if (!libraryOpen) void loadRecordings(); }}><Menu size={15} /> UPLOADED RECORDINGS</button>
        </div>
        {libraryOpen && <div className="panel" style={{ marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}><p className="admin-kicker">UPLOADED RECORDINGS</p><button className="secondary-button" onClick={() => setLibraryOpen(false)}><X size={14} /></button></div>
          {recordings.length === 0 ? <p className="helper">No uploaded recordings yet.</p> : recordings.map(item => {
            const publicUrl = supabase?.storage.from("audio-recordings").getPublicUrl(item.name).data.publicUrl || "";
            return <div key={item.name} className="track-row"><div className="track-info"><b>{item.name.replace(/^\d+-/, "")}</b><small>{item.created_at ? new Date(item.created_at).toLocaleString() : "Uploaded recording"}</small></div><button className="select-button" onClick={() => { setAudioName(item.name.replace(/^\d+-/, "").replace(/\.[^.]+$/, "")); setAudioUrl(publicUrl); setMessage("Recording selected. Press PLAY FOR EVERYONE."); }}>SELECT</button><button className="select-button" aria-label="Delete recording" disabled={!!playback.audio_url && (playback.audio_url.includes(encodeURIComponent(item.name)) || playback.audio_url.includes(item.name))} title="Stop this recording before deleting it" onClick={() => void deleteRecording(item.name)}><Trash2 size={14} /></button></div>;
          })}
        </div>}

        <label>Audio name
          <input value={audioName} onChange={e => setAudioName(e.target.value)} placeholder="e.g. Live Session" />
        </label>
        <label>Direct audio URL
          <input value={audioUrl} onChange={e => setAudioUrl(e.target.value)} type="url" placeholder="https://example.com/audio.mp3" />
        </label>
        <button className="primary-button full" disabled={busy} onClick={() => void playUrl()}>
          <Play size={17} /> {busy ? "Starting..." : "PLAY FOR EVERYONE"}
        </button>

        <div className="panel" style={{ marginTop: 22, padding: 20 }}>
          <p className="admin-kicker">CURRENT LIVE AUDIO</p>
          <h2 style={{ marginTop: 8 }}>{playback.audio_name || "Nothing playing"}</h2>
          <p className="helper" style={{ overflowWrap: "anywhere" }}>
            {playback.audio_url || "Your live audio URL will appear here."}
          </p>
          <audio style={{ display: "none" }} key={playback.audio_url || "none"} src={playback.audio_url || undefined} preload="metadata" onLoadedMetadata={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)} onDurationChange={event => setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0)} />
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16, fontSize: 10, color: "#9aaabd", fontVariantNumeric: "tabular-nums" }}><span>{formatClock(currentPosition(playback))}</span><span>{formatClock(duration)}</span></div>
          <input aria-label="Seek live audio" type="range" min="0" max={duration || 0} step="1" value={Math.min(position, duration || 0)} disabled={!playback.audio_url || !duration || busy} onChange={event => setPosition(Number(event.target.value))} onMouseUp={() => void seekTo(position)} onTouchEnd={() => void seekTo(position)} style={{ width: "100%", margin: "10px 0 16px", accentColor: "#82c9ff" }} />
          <div className="control-row">
            <button aria-label="Rewind 10 seconds" disabled={!playback.audio_url || busy} onClick={() => void seek(-10)}><Rewind /></button>
            <button className="play-control" aria-label={playback.is_playing ? "Pause for everyone" : "Play for everyone"} disabled={!playback.audio_url || busy} onClick={() => void (playback.is_playing ? pause() : resume())}>
              {playback.is_playing ? <span style={{ fontSize: 13, fontWeight: 700 }}>Ⅱ</span> : <Play />}
            </button>
            <button aria-label="Forward 10 seconds" disabled={!playback.audio_url || busy} onClick={() => void seek(10)}><SkipForward /></button>
          </div>
          <p className="helper">{message}</p>
          <p className="muted small">All connected listeners follow this stream. Some browsers may require the listener to tap once to allow sound.</p>
        </div>
      </section>
    </main>
  );
}
