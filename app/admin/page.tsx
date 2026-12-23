"use client";

import { useEffect, useState } from "react";
import { Activity, AudioLines, ImagePlus, Library, LogOut, Pause, Play, Radio, Rewind, Settings2, SkipForward, UploadCloud, Users, Link2, CheckCircle2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Track = { id: string; audio_name: string; audio_url: string; duration: number | null; created_at: string };
type Playback = { active_audio_id: string | null; audio_name: string | null; audio_url: string | null; is_playing: boolean; current_position: number; playback_started_at: string | null };
const blankPlayback: Playback = { active_audio_id: null, audio_name: null, audio_url: null, is_playing: false, current_position: 0, playback_started_at: null };

function livePosition(p: Playback) {
  if (!p.is_playing || !p.playback_started_at) return Number(p.current_position || 0);
  return Math.max(0, Number(p.current_position || 0) + (Date.now() - new Date(p.playback_started_at).getTime()) / 1000);
}

export default function AdminPage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [playback, setPlayback] = useState<Playback>(blankPlayback);
  const [logo, setLogo] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Sign in with your Supabase admin account.");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [audioName, setAudioName] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [testState, setTestState] = useState("");

  const refresh = async () => {
    if (!supabase) return;
    const [{ data: list, error: listError }, { data: current }, { data: settings }] = await Promise.all([
      supabase.from("audio_tracks").select("*").order("created_at", { ascending: false }),
      supabase.from("playback_state").select("*").eq("id", 1).maybeSingle(),
      supabase.from("site_settings").select("logo_url").eq("id", 1).maybeSingle()
    ]);
    if (listError) setMessage(`Library load failed: ${listError.message}`);
    setTracks((list || []) as Track[]);
    if (current) setPlayback(current as Playback);
    setLogo(settings?.logo_url || "");
  };

  useEffect(() => { if (signedIn) void refresh(); }, [signedIn]);

  const login = async () => {
    if (!supabase) return setMessage("Add your Supabase environment variables first.");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return setMessage(error.message);
    setSignedIn(true); setMessage("Signed in. Loading your control room...");
  };

  const testUrl = async () => {
    setTestState("");
    if (!audioUrl.trim()) return setTestState("Paste an audio URL first.");
    try {
      const parsed = new URL(audioUrl.trim());
      if (parsed.protocol !== "https:") return setTestState("Please use a public HTTPS audio URL.");
    } catch { return setTestState("That URL does not look valid."); }
    setTestState("Checking audio stream...");
    const probe = new Audio();
    probe.preload = "metadata";
    probe.onloadedmetadata = () => setTestState(`Audio link works. Duration: ${Number.isFinite(probe.duration) ? `${Math.floor(probe.duration / 60)}:${String(Math.floor(probe.duration % 60)).padStart(2, "0")}` : "not reported"}.`);
    probe.onerror = () => setTestState("Could not load this audio. Check that it is a public direct audio URL and supports browser playback.");
    probe.src = audioUrl.trim();
    probe.load();
  };

  const addTrack = async () => {
    if (!supabase) return;
    if (!audioName.trim() || !audioUrl.trim()) return setMessage("Enter both an audio name and a direct audio URL.");
    try { const u = new URL(audioUrl.trim()); if (u.protocol !== "https:") throw new Error(); }
    catch { return setMessage("Please enter a valid HTTPS audio URL."); }
    setBusy(true);
    const { error } = await supabase.from("audio_tracks").insert({ audio_name: audioName.trim(), audio_url: audioUrl.trim() });
    setMessage(error ? `Could not add audio: ${error.message}` : "Audio URL added to your library.");
    if (!error) { setAudioName(""); setAudioUrl(""); setTestState(""); await refresh(); }
    setBusy(false);
  };

  const uploadLogo = async (file?: File) => {
    if (!file || !supabase) return;
    setBusy(true);
    const path = `global-logo-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "-")}`;
    const { error } = await supabase.storage.from("branding").upload(path, file, { upsert: true });
    if (error) setMessage(error.message);
    else {
      const { data } = supabase.storage.from("branding").getPublicUrl(path);
      const { error: updateError } = await supabase.from("site_settings").upsert({ id: 1, logo_url: data.publicUrl, updated_at: new Date().toISOString() });
      setMessage(updateError ? updateError.message : "Global logo updated for listeners.");
      await refresh();
    }
    setBusy(false);
  };

  const control = async (patch: Partial<Playback>) => {
    if (!supabase) return;
    const { error } = await supabase.from("playback_state").upsert({ id: 1, ...patch, updated_at: new Date().toISOString() });
    setMessage(error ? `Playback update failed: ${error.message}` : "Playback command sent to listeners.");
    if (!error) setPlayback(prev => ({ ...prev, ...patch }));
  };

  const activate = async (track: Track) => {
    await control({ active_audio_id: track.id, audio_name: track.audio_name, audio_url: track.audio_url, is_playing: true, current_position: 0, playback_started_at: new Date().toISOString() });
  };
  const seekBy = async (delta: number) => {
    const next = Math.max(0, livePosition(playback) + delta);
    await control({ current_position: next, playback_started_at: playback.is_playing ? new Date().toISOString() : null });
  };
  const pause = async () => control({ current_position: livePosition(playback), is_playing: false, playback_started_at: null });
  const resume = async () => control({ current_position: livePosition(playback), is_playing: true, playback_started_at: new Date().toISOString() });

  if (!signedIn) return <main className="admin-login"><div className="login-card"><div className="admin-logo"><AudioLines /></div><p className="admin-kicker">AURA / CONTROL ROOM</p><h1>Welcome back.</h1><p className="muted">Sign in to manage your listening experience.</p><label>Email address<input value={email} onChange={e => setEmail(e.target.value)} type="email" placeholder="admin@example.com" /></label><label>Password<input value={password} onChange={e => setPassword(e.target.value)} type="password" placeholder="Your password" /></label><button className="primary-button full" onClick={login}>Sign in <LogOut size={16} /></button><p className="helper">{message}</p></div></main>;

  const activeTrack = tracks.find(t => t.id === playback.active_audio_id);
  return <main className="admin-shell">
    <aside className="sidebar"><div className="sidebar-brand"><div className="brand-mark"><AudioLines /></div><b>AURA<span> ADMIN</span></b></div><div className="nav-label">WORKSPACE</div><a className="nav-item selected"><Activity size={17}/> Overview</a><a className="nav-item"><Library size={17}/> Audio library</a><a className="nav-item"><Radio size={17}/> Live controls</a><div className="nav-label settings-label">PREFERENCES</div><a className="nav-item"><ImagePlus size={17}/> Brand identity</a><a className="nav-item"><Settings2 size={17}/> Settings</a><div className="sidebar-bottom"><div className="admin-avatar">A</div><div><b>Administrator</b><small>Workspace owner</small></div></div></aside>
    <section className="admin-main">
      <header className="admin-header"><div><p className="admin-kicker">CONTROL CENTER / OVERVIEW</p><h1>Good to see you.</h1><p className="muted">Your audio experience, all in one place.</p></div><div className="live-pill"><span className="status-dot live"/> SYSTEM ONLINE</div></header>
      <div className="stats-grid"><div className="stat-card"><span><Library size={17}/> AUDIO LIBRARY</span><strong>{tracks.length}</strong><small>Saved audio links</small></div><div className="stat-card"><span><Radio size={17}/> LIVE STATUS</span><strong>{playback.is_playing ? "Live" : "Idle"}</strong><small>Global playback</small></div><div className="stat-card"><span><Users size={17}/> LISTENERS</span><strong>—</strong><small>Realtime count not configured</small></div></div>
      <div className="admin-grid">
        <div className="panel playback-panel"><div className="panel-heading"><div><p className="admin-kicker">GLOBAL PLAYER</p><h2>Now playing</h2></div><span className="live-pill"><span className="status-dot live"/> LIVE</span></div><div className="now-playing"><div className="track-art"><AudioLines size={30}/></div><div><h3>{playback.audio_name || "Nothing playing yet"}</h3><p>{playback.audio_url ? "Broadcasting one global stream" : "Choose a track from your library"}</p></div></div><div className="control-row"><button aria-label="Rewind 10 seconds" onClick={() => void seekBy(-10)} disabled={!playback.audio_url}><Rewind/></button><button className="play-control" onClick={() => void resume()} disabled={!playback.audio_url}><Play/></button><button onClick={() => void pause()} disabled={!playback.audio_url}><Pause/></button><button aria-label="Forward 10 seconds" onClick={() => void seekBy(10)} disabled={!playback.audio_url}><SkipForward/></button></div><p className="helper">{message}</p></div>
        <div className="panel brand-panel"><div className="panel-heading"><div><p className="admin-kicker">BRAND IDENTITY</p><h2>Global logo</h2></div><ImagePlus size={20}/></div><div className="logo-preview">{logo ? <img src={logo} alt="Current global logo"/> : <AudioLines size={34}/>}</div><p className="muted small">One logo across every listener session.</p><label className="upload-button primary-button"><UploadCloud size={17}/> {busy ? "Saving..." : "Change logo"}<input type="file" accept="image/*" hidden onChange={e => uploadLogo(e.target.files?.[0])}/></label></div>
      </div>
      <div className="panel library-panel"><div className="panel-heading"><div><p className="admin-kicker">YOUR CONTENT</p><h2>Audio library</h2></div><span className="live-pill"><Link2 size={13}/> EXTERNAL URLS</span></div>
        <div className="url-entry"><div className="url-entry-heading"><b>Add audio by URL</b><span>No audio files stored in Supabase</span></div><label>Audio name<input value={audioName} onChange={e => setAudioName(e.target.value)} placeholder="e.g. Evening Meditation" /></label><label>Direct audio URL<input value={audioUrl} onChange={e => { setAudioUrl(e.target.value); setTestState(""); }} placeholder="https://your-host.com/audio/track.mp3" type="url" /></label><div className="url-actions"><button className="secondary-button" onClick={() => void testUrl()}><CheckCircle2 size={15}/> Test URL</button><button className="primary-button" disabled={busy} onClick={() => void addTrack()}>{busy ? "Adding..." : "Add to library"}</button></div>{testState && <p className="helper">{testState}</p>}</div>
        {tracks.length ? <div className="track-list">{tracks.map(track => <div className="track-row" key={track.id}><div className="track-icon"><AudioLines size={18}/></div><div className="track-info"><b>{track.audio_name}</b><small className="url-truncate">{track.audio_url}</small></div>{track.id === playback.active_audio_id && <span className="active-tag">ACTIVE</span>}<button className={track.id === playback.active_audio_id ? "select-button active" : "select-button"} onClick={() => void activate(track)}>{track.id === playback.active_audio_id ? "Broadcasting" : "Set active"}</button></div>)}</div> : <div className="empty-state"><div><AudioLines size={25}/></div><b>Your library is ready for its first track</b><p>Paste a public direct audio URL above to get started.</p></div>}
      </div>
      <footer className="admin-footer">AURA AUDIO PLATFORM <span>BUILT FOR A BETTER LISTENING EXPERIENCE</span></footer>
    </section>
  </main>;
}
