"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarDays, ChevronDown, LocateFixed, MapPin, Pause, Play, Radio, Search, Shuffle, SkipBack, SkipForward, SlidersHorizontal } from "lucide-react";
import { Artwork, CalendarTile, dateLabel, isoDate, Modal, SaveArtist, showTime } from "./Shared";
import { PlayButton, usePlayback } from "./Playback";

type Show = {
  show_id: string;
  show_date: string;
  start_time: string | null;
  artist_id: string;
  artist_name: string;
  venue_id: string;
  venue_name: string;
  venue_picture_url: string | null;
  venue_has_upload: boolean;
  address: string;
  distanceKm: number;
  songs: Song[];
  pick: number;
  picture_url: string | null;
  has_upload: boolean;
};
type Song = { id: string; title: string; url: string | null };

function source(song?: Song) {
  return song ? song.url || `/api/samples/${song.id}/audio` : "";
}

function songTitle(song: Song, artist: string) {
  return song.title === `${artist} sample tone` ? "Sample tone" : song.title;
}

function randomSong(show: Show) {
  return show.songs[Math.floor(Math.random() * show.songs.length)];
}

function withPicks(shows: Omit<Show, "pick">[]): Show[] {
  const picks = new Map<string, number>();
  return shows.map(show => {
    if (!picks.has(show.artist_id)) picks.set(show.artist_id, Math.floor(Math.random() * show.songs.length));
    return { ...show, pick: picks.get(show.artist_id)! };
  });
}

function SongPicks({ show, active, playing, choose }: {
  show: Show; active?: string; playing: boolean; choose: (song: Song) => void;
}) {
  return (
    <div className="song-picks" role="group" aria-label={`${show.artist_name} top songs`}>
      {show.songs.map(song => {
        const live = song.id === active;
        const Icon = live && playing ? Pause : Play;
        const title = songTitle(song, show.artist_name);
        return (
          <button key={song.id} type="button" className={`song-pick${live ? " active" : ""}`} aria-pressed={live && playing}
            aria-label={`${live && playing ? "Pause" : "Play"} ${title} by ${show.artist_name}`} onClick={() => choose(song)}>
            <Icon fill="currentColor" strokeWidth={1.5} /><span>{title}</span>
          </button>
        );
      })}
    </div>
  );
}

function portrait(show: Show) {
  return show.picture_url || (show.has_upload ? `/api/artists/${show.artist_id}/picture` : null);
}

const toronto = { place: "Toronto, ON", lat: 43.7417, lng: -79.3733 };
type Filters = typeof toronto & { radiusKm: number; from: string; to: string };

async function findShows({ lat, lng, radiusKm, from, to }: Filters, signal?: AbortSignal): Promise<Show[]> {
  const query = new URLSearchParams({ lat: String(lat), lng: String(lng), radiusKm: String(radiusKm), from, to });
  const response = await fetch(`/api/radio?${query}`, { signal });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not load shows.");
  return withPicks(data.shows);
}

function FilterDialog({ filters, close, apply }: {
  filters: Filters; close: () => void; apply: (next: Filters) => Promise<void>;
}) {
  const [place, setPlace] = useState(filters.place);
  const [position, setPosition] = useState({ ...filters });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function locate() {
    if (!navigator.geolocation) return setError("Location is unavailable. Enter a city or postal code.");
    setBusy(true);
    setError("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setPosition({ ...filters, place: "Your location", lat: coords.latitude, lng: coords.longitude });
      setPlace("Your location");
      setBusy(false);
    }, () => {
      setError("Couldn’t access your location. Enter a city or postal code.");
      setBusy(false);
    }, { timeout: 10000 });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      let location = position;
      if (place.trim() !== position.place) {
        const response = await fetch(`/api/geocode?q=${encodeURIComponent(place.trim())}`);
        const hit = await response.json();
        if (!response.ok) throw new Error(hit.error || "Try a different location.");
        location = { ...position, place: hit.label || place.trim(), lat: hit.lat, lng: hit.lng };
      }
      await apply({ ...location, radiusKm: Number(fields.get("radius")), from: String(fields.get("from")), to: String(fields.get("to")) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not find shows. Try again.");
      setBusy(false);
    }
  }
  return (
    <Modal title="Find shows" close={close}>
      <form className="stack" onSubmit={submit}>
        <label>City, address, or postal code<input value={place} onChange={e => setPlace(e.target.value)} required /></label>
        <button type="button" className="text-button" disabled={busy} onClick={locate}><LocateFixed /> Use my location</button>
        <label>Radius (km)<input type="number" min={1} max={250} name="radius" defaultValue={filters.radiusKm} required /></label>
        <div className="pair">
          <label>From<input type="date" name="from" defaultValue={filters.from} required /></label>
          <label>To<input type="date" name="to" defaultValue={filters.to} required /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}><Search />{busy ? "Searching…" : "Find shows"}</button>
      </form>
    </Modal>
  );
}

function Sleeve({ show, playing }: { show?: Show; playing: boolean }) {
  return (
    <div className="sleeve" aria-hidden>
      <div className={`vinyl${playing ? " spinning" : ""}`} />
      <Artwork src={show ? portrait(show) : "/prints/cedar.webp"} name={show?.artist_name || "B"} />
    </div>
  );
}

function Station({ shows, loading, openFilters, children }: {
  shows: Show[]; loading: boolean; openFilters: () => void; children: React.ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState<string>();
  const [shuffle, setShuffle] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const deck = useRef<HTMLElement>(null);
  const queue = useMemo(() => {
    const seen = new Set<string>();
    return shows.filter(show => {
      if (!show.songs.length || seen.has(show.artist_id)) return false;
      seen.add(show.artist_id);
      return true;
    });
  }, [shows]);
  const current = queue[index];
  const song = current && (current.songs.find(item => item.id === choice) ?? current.songs[current.pick]);
  const player = usePlayback(source(song), next);
  const ordered = useMemo(() => [...shows].sort((a, b) => a.show_date.localeCompare(b.show_date)
    || (a.start_time || "").localeCompare(b.start_time || "")), [shows]);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(deck.current!);
    return () => observer.disconnect();
  }, []);

  function play(i: number, chosen = randomSong(queue[i])) {
    setIndex(i);
    setChoice(chosen.id);
    player.play(source(chosen));
  }
  function playSong(show: Show, chosen: Song) {
    if (chosen.id === song?.id) return player.toggle();
    play(queue.findIndex(item => item.artist_id === show.artist_id), chosen);
  }
  function next() {
    const step = shuffle ? 1 + Math.floor(Math.random() * (queue.length - 1)) : 1;
    play((index + step) % queue.length);
  }

  return (
    <>
      <section className="deck" ref={deck} aria-label="Local radio" aria-busy={loading}>
        <svg aria-hidden className="grooves" viewBox="0 0 550 400" preserveAspectRatio="none">
          {Array.from({ length: 27 }, (_, i) => (
            <path key={i} d={`M-5 ${45 + i * 9} C155 ${215 + i * 10} 298 ${-145 + i * 13} ${397 + i * 6} 420`} />
          ))}
        </svg>
        <Sleeve show={current} playing={player.playing} />
        {current ? (
          <div className="console">
            <div className="spread">
              <div className="eyebrow"><Radio /> {player.playing ? "Now playing" : "Local radio"}</div>
              <SaveArtist artist={{ id: current.artist_id, name: current.artist_name, hasPicture: Boolean(portrait(current)) }} />
            </div>
            <div aria-live="polite">
              <h1><Link href={`/artist/${current.artist_id}`}>{current.artist_name}</Link></h1>
              <p className="track-title">{songTitle(song!, current.artist_name)}</p>
            </div>
            {current.songs.length > 1 && <SongPicks show={current} active={song?.id} playing={player.playing} choose={item => playSong(current, item)} />}
            <div className="gig-links">
              {ordered.filter(show => show.artist_id === current.artist_id).map(show => (
                <Link key={show.show_id} href={`/venue/${show.venue_id}`}>
                  <MapPin /> {show.venue_name} · {dateLabel(show.show_date)}
                </Link>
              ))}
            </div>
            {player.timeline}
            <div className="transport">
              <button className="icon" aria-label="Previous artist" onClick={() => play((index + queue.length - 1) % queue.length)}><SkipBack fill="currentColor" /></button>
              <PlayButton playing={player.playing} onClick={player.toggle} label="radio" />
              <button className="icon" aria-label="Next artist" onClick={next}><SkipForward fill="currentColor" /></button>
              <button className="icon shuffle" aria-label="Shuffle" aria-pressed={shuffle} disabled={queue.length < 2} onClick={() => setShuffle(!shuffle)}><Shuffle /></button>
              {player.volume}
            </div>
            {player.element}
          </div>
        ) : (
          <div className="stack">
            <div className="eyebrow"><Radio /> Local radio</div>
            <h1>{loading ? "Tuning in…" : shows.length ? "No samples yet" : "No shows found"}</h1>
            {!loading && <button className="fit" onClick={openFilters}>Change location or dates</button>}
          </div>
        )}
      </section>
      {current && offscreen && player.playing && (
        <div className="mini row">
          <button className="text-button" onClick={() => deck.current?.scrollIntoView()}>{current.artist_name}</button>
          <PlayButton playing onClick={player.toggle} label="radio" />
          <button className="icon" aria-label="Next artist" onClick={next}><SkipForward /></button>
        </div>
      )}
      {children}
      <section className="lineup" aria-label="Shows">
        {ordered.map(show => {
          const selected = show.artist_id === current?.artist_id;
          const venueSrc = show.venue_picture_url || (show.venue_has_upload ? `/api/venues/${show.venue_id}/picture` : null);
          return (
            <article className={`gig${selected && player.playing ? " live" : ""}`} key={show.show_id}>
              <CalendarTile date={show.show_date} />
              <div className="gig-artist">
                <Link className="row" href={`/artist/${show.artist_id}`}>
                  <Artwork name={show.artist_name} src={portrait(show)} />
                  <div><strong>{show.artist_name}</strong><span>{dateLabel(show.show_date, { weekday: "short" })} · {showTime(show.start_time)}</span></div>
                </Link>
                {show.songs.length > 0 && <SongPicks show={show} active={selected ? song?.id : undefined} playing={player.playing}
                  choose={item => playSong(show, item)} />}
              </div>
              <Link className="room row" href={`/venue/${show.venue_id}`}>
                {venueSrc ? <Artwork src={venueSrc} name={show.venue_name} /> : <MapPin />}
                <div><strong>{show.venue_name}</strong><span>{show.address}</span></div>
              </Link>
              <span className="distance"><MapPin /> {show.distanceKm.toFixed(1)} km</span>
              {show.songs.length ? (
                <PlayButton playing={selected && player.playing} label={show.artist_name}
                  onClick={() => selected ? player.toggle() : play(queue.findIndex(item => item.artist_id === show.artist_id))} />
              ) : <span className="muted">No audio</span>}
            </article>
          );
        })}
      </section>
    </>
  );
}

export function RadioPage() {
  const [filters, setFilters] = useState<Filters>(() => ({ ...toronto, radiusKm: 40, from: isoDate(), to: isoDate(30) }));
  const [shows, setShows] = useState<Show[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const initial = useRef(filters);
  useEffect(() => {
    const controller = new AbortController();
    findShows(initial.current, controller.signal)
      .then(setShows)
      .catch(() => { if (!controller.signal.aborted) setError("Couldn’t load your station. Try finding shows again."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function apply(next: Filters) {
    const results = await findShows(next);
    setShows(results);
    setFilters(next);
    setError("");
    setOpen(false);
  }
  return (
    <main className="frame radio">
      <Station key={JSON.stringify(filters)} shows={shows} loading={loading} openFilters={() => setOpen(true)}>
      <div className="spread lineup-head">
        <h2>Shows near you</h2>
        <div className="row filter-row">
          <button className="outline" disabled={loading} onClick={() => setOpen(true)}><MapPin /><span>{filters.place}</span><ChevronDown /></button>
          <button className="outline" disabled={loading} onClick={() => setOpen(true)}><CalendarDays />
            {loading ? "Dates" : `${dateLabel(filters.from)} – ${dateLabel(filters.to)}`}<ChevronDown />
          </button>
          <button className="outline" disabled={loading} onClick={() => setOpen(true)}><SlidersHorizontal />{filters.radiusKm} km</button>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      </Station>
      {open && <FilterDialog filters={filters} close={() => setOpen(false)} apply={apply} />}
    </main>
  );
}
