
  return (
    <main className="admin-login">
      <section className="login-card" style={{ width: "min(680px, 94vw)" }}>
        <div className="admin-logo"><AudioLines /></div>
        <p className="admin-kicker">FLYING HORSE / LIVE CONTROL</p>
        <h1>Play audio for everyone.</h1>
        <p className="muted">Paste one public direct audio URL below. No audio library and no file upload.</p>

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
            {playback.audio_url || "Your current stream will appear here."}
          </p>
          <div className="control-row">
            <button aria-label="Rewind 10 seconds" disabled={!playback.audio_url || busy} onClick={() => void seek(-10)}><Rewind /></button>
            <button className="play-control" disabled={!playback.audio_url || busy} onClick={() => void resume()}><Play /></button>
            <button disabled={!playback.audio_url || busy} onClick={() => void pause()}><Pause /></button>
            <button aria-label="Forward 10 seconds" disabled={!playback.audio_url || busy} onClick={() => void seek(10)}><SkipForward /></button>
          </div>
          <p className="helper">{message}</p>
          <p className="muted small">Changes are broadcast to connected listeners. A listener may need one tap if their browser blocks autoplay.</p>
        </div>
      </section>
    </main>
  );
}
