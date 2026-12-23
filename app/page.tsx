 "use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, Headphones, Radio, Volume2, Wifi } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Playback = {
  active_audio_id: string | null;
  audio_name: string;
  audio_url: string | null;
  is_playing: boolean;
  current_position: number;
  playback_started_at: string | null;
  logo_url: string | null;
};

const initial: Playback = {
  active_audio_id: null, audio_name: "A moment of calm", audio_url: null,
  is_playing: false, current_position: 0, playback_started_at: null, logo_url: null
};

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "00:00";
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export default function ListenPage() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<Playback>(initial);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [needsTap, setNeedsTap] = useState(false);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;

    const load = async () => {
