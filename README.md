# AURA — URL-based live audio platform starter

A Next.js starter for the agreed two-portal platform:
- Public listener page: `/`
- Admin control room: `/admin`
- Admin pastes a **public direct HTTPS audio URL** and a track name; no audio file is uploaded to Supabase.
- Admin can test the URL, add it to the library, and activate one global track.
- Admin can play, pause, rewind 10 seconds, and forward 10 seconds for the global stream.
- One global logo is uploaded separately to the `branding` bucket and shown to all listeners.
- Supabase Realtime broadcasts playback and logo changes to connected listener pages.
- Listener page has no pause/seek/skip controls and offers a Tap to Start fallback when browser autoplay is blocked.

## Run locally

1. Install Node.js 20+.
2. Copy `.env.example` to `.env.local` and fill in the Supabase project URL and anon key.
3. Run `npm install`.
4. Run `npm run dev`.
5. Open `http://localhost:3000` and `http://localhost:3000/admin`.

## Supabase setup

1. Create a Supabase project.
2. Run `supabase-schema.sql` in Supabase SQL Editor.
3. Create an admin account under **Authentication → Users**.
4. Copy that user's UUID and run the admin bootstrap SQL at the bottom of `supabase-schema.sql` after replacing the placeholder UUID. This adds the account to `public.admin_users`.
5. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `.env.local` locally and to Vercel project environment variables.
6. Deploy the repository to Vercel.

The SQL creates only a `branding` Storage bucket for the single global logo. There is intentionally **no audio bucket**. Audio URLs and metadata are stored in the database; the external host serves the actual audio bytes.

## Audio URL requirements

Use a public, direct HTTPS media URL (for example, a direct MP3/AAC/M4A resource) that the browser can load and seek. A webpage/share link is not the same as a direct audio stream. Google Drive share links, YouTube links, and private/expiring URLs generally will not work as-is. The Test URL button checks whether the browser can load media metadata; it cannot guarantee every listener's network, codec, CORS, or seeking behavior.

Your external audio host serves all listener traffic and may charge for bandwidth. Supabase does not store/serve the audio files in this design. Prefer a host/CDN that supports HTTPS, byte-range requests, and reliable public availability.

## Important production notes

- This is a starter implementation, not a deployed or fully load-tested production service. Configure Supabase, add the admin UUID, and test with your actual audio host before launch.
- RLS restricts database writes and logo uploads to users manually added to `admin_users`. Never expose a Supabase service-role key in the browser or commit it to GitHub.
- Playback state uses a base position plus `playback_started_at`, allowing listeners to estimate the current global position when they join. This is a useful starter sync model, not frame-accurate broadcast synchronization; production use should add server-side RPC commands, periodic drift correction, and load/reconnect testing.
- Browser autoplay with sound is not guaranteed. Some browsers require a one-time user gesture; the listener page includes a Tap to Start fallback.
- A public audio URL can be copied or recorded. Hiding player controls is not DRM.
- The admin panel currently has no listener-count telemetry or track-delete UI.

## GitHub → Vercel deployment

Push this folder to GitHub, import the repository in Vercel, add the two `NEXT_PUBLIC_SUPABASE_*` variables, and deploy. Do not commit `.env.local` or service-role keys.
