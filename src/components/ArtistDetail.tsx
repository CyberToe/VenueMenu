"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Detail = {
  artist: {
    id: string;
    name: string;
    bio: string;
    hasPicture: boolean;
    pictureUrl: string | null;
    claimed: boolean;
    mine: boolean;
    canEdit: boolean;
  };
  samples: Array<{ id: string; title: string; kind: string; source_url: string | null }>;
  links: Array<{ id: string; platform: string; url: string }>;
  shows: Array<{ id: string; show_date: string; start_time: string | null; venue_id: string; venue_name: string; address: string }>;
};

type Venue = { id: string; name: string; address: string };

function embedSrc(platform: string, value: string): string | null {
  try {
    const url = new URL(value);
    if (platform === "youtube") {
      const id = url.hostname.includes("youtu.be") ? url.pathname.slice(1) : url.searchParams.get("v");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (platform === "spotify") {
      const parts = url.pathname.split("/").filter(Boolean);
      return parts.length >= 2 ? `https://open.spotify.com/embed/${parts[0]}/${parts[1]}` : null;
    }
    if (platform === "soundcloud") return `https://w.soundcloud.com/player/?url=${encodeURIComponent(value)}`;
    if (platform === "apple") return value.replace("https://music.apple.com/", "https://embed.music.apple.com/");
    return null;
  } catch {
    return null;
  }
}

function todayIso() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatShowDate(value: string, startTime: string | null) {
  const [year, month, day] = value.split("-").map(Number);
  const label = new Date(year, month - 1, day).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return startTime ? `${label} at ${startTime}` : label;
}

export function ArtistDetail({ id, editing = false }: { id: string; editing?: boolean }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [venueId, setVenueId] = useState("");
  const [newVenueName, setNewVenueName] = useState("");
  const [newVenueAddress, setNewVenueAddress] = useState("");
  const [showDate, setShowDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [platform, setPlatform] = useState("bandcamp");
  const [linkUrl, setLinkUrl] = useState("");

  async function load() {
    const [artistResponse, venueResponse] = await Promise.all([fetch(`/api/artists/${id}`), fetch("/api/venues")]);
    const artistData = await artistResponse.json();
    const venueData = await venueResponse.json();
    if (!artistResponse.ok) {
      setError(artistData.error || "Artist not found.");
      return;
    }
    setDetail(artistData);
    setName(artistData.artist.name);
    setBio(artistData.artist.bio);
    setVenues(venueData.venues ?? []);
  }

  useEffect(() => {
    void load();
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/artists/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, bio }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Could not save.");
    else await load();
  }

  async function claim() {
    const response = await fetch(`/api/artists/${id}/claim`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Could not claim this page.");
    else await load();
  }

  async function addShow(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch(`/api/artists/${id}/shows`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ venueId: venueId || undefined, newVenueName, newVenueAddress, showDate, startTime }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not add the show.");
      return;
    }
    setNewVenueName("");
    setNewVenueAddress("");
    await load();
  }

  async function addPicture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const response = await fetch(`/api/artists/${id}/picture`, {
      method: "POST",
      body: new FormData(form),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not save the picture.");
      return;
    }
    form.reset();
    await load();
  }

  async function addSample(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const response = await fetch(`/api/artists/${id}/samples`, { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not add the sample.");
      return;
    }
    formEl.reset();
    await load();
  }

  async function addLink(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/artists/${id}/links`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform, url: linkUrl }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Could not add the link.");
    else {
      setLinkUrl("");
      await load();
    }
  }

  if (!detail) return <main><p>{error || "Loading artist…"}</p></main>;

  const editable = detail.artist.canEdit;
  const upcoming = detail.shows
    .filter((show) => show.show_date >= todayIso())
    .sort((a, b) => a.show_date.localeCompare(b.show_date) || (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  const picture = detail.artist.hasPicture
    ? detail.artist.pictureUrl || `/api/artists/${detail.artist.id}/picture`
    : null;

  if (!editing) {
    return (
      <main className="stack">
        <p className="muted"><Link href="/">Radio</Link></p>
        <section className="profile">
          {picture ? <img className="portrait" alt="" src={picture} /> : null}
          <div>
            <h1>{detail.artist.name}</h1>
            <p>{detail.artist.bio || "No bio yet."}</p>
          </div>
        </section>
        <section className="panel stack">
          <h2>Upcoming shows</h2>
          {upcoming.length === 0 ? <p className="muted">No upcoming shows.</p> : null}
          {upcoming.map((show) => (
            <p key={show.id}>
              <strong>{formatShowDate(show.show_date, show.start_time)}</strong>
              {" · "}
              <Link href={`/venue/${show.venue_id}`}>{show.venue_name}</Link>
              <span className="muted"> · {show.address}</span>
            </p>
          ))}
        </section>
        {editable ? <p><Link href={`/artist/${detail.artist.id}?edit=1`}>Edit this page</Link></p> : null}
      </main>
    );
  }

  return (
    <main className="stack">
      <div>
        <p className="muted"><Link href="/artist">Artists</Link></p>
        <h1>{detail.artist.name}</h1>
        <p>
          <span className="badge">{detail.artist.claimed ? (detail.artist.mine ? "Claimed by you" : "Claimed") : "Unclaimed"}</span>
        </p>
        {!detail.artist.claimed ? <button type="button" onClick={() => void claim()}>Claim this artist page</button> : null}
      </div>

      {error ? <p className="error">{error}</p> : null}

      <form className="panel stack" onSubmit={(event) => void save(event)}>
        <label>Name<input value={name} onChange={(event) => setName(event.target.value)} disabled={!editable} /></label>
        <label>Bio<textarea value={bio} onChange={(event) => setBio(event.target.value)} disabled={!editable} rows={3} /></label>
        {editable ? <button type="submit">Save artist</button> : <p className="muted">Only the person who claimed this page can edit it.</p>}
      </form>

      <section className="panel stack">
        <h2>Picture</h2>
        <p className="muted">This picture shows on the radio while the artist’s sample is playing.</p>
        {detail.artist.hasPicture ? (
          <img
            className="portrait"
            alt=""
            src={detail.artist.pictureUrl || `/api/artists/${detail.artist.id}/picture`}
          />
        ) : (
          <p className="muted">No picture yet.</p>
        )}
        {editable ? (
          <form className="stack" onSubmit={(event) => void addPicture(event)}>
            <label>Picture file<input name="file" type="file" accept="image/jpeg,image/png,image/gif,image/webp" /></label>
            <label>Or direct picture link<input name="sourceUrl" placeholder="https://example.com/photo.jpg" /></label>
            <button type="submit">Save picture</button>
          </form>
        ) : null}
      </section>

      <section className="panel stack">
        <h2>Samples</h2>
        <p className="muted">Upload an audio file, or paste a direct https link to an audio file. Platform pages are listen links, and the radio does not pull audio from them.</p>
        {detail.samples.map((sample) => (
          <div key={sample.id}>
            <strong>{sample.title}</strong>
            <audio controls src={sample.kind === "url" && sample.source_url ? sample.source_url : `/api/samples/${sample.id}/audio`} />
          </div>
        ))}
        {editable ? (
          <form className="stack" onSubmit={(event) => void addSample(event)}>
            <label>Title<input name="title" /></label>
            <label>MP3 or other audio file<input name="file" type="file" accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/flac,.mp3,.wav,.ogg,.m4a,.aac,.flac" /></label>
            <label>Or direct audio file link<input name="sourceUrl" placeholder="https://example.com/track.mp3" /></label>
            <label className="row"><input name="license" type="checkbox" value="yes" required /> I have the right to let BITRadio stream this recording.</label>
            <button type="submit">Add sample</button>
          </form>
        ) : null}
      </section>

      <section className="panel stack">
        <h2>Shows</h2>
        {detail.shows.map((show) => (
          <p key={show.id}>
            {show.show_date}{show.start_time ? ` · ${show.start_time}` : ""} · <Link href={`/venue/${show.venue_id}`}>{show.venue_name}</Link>
            <span className="muted"> · {show.address}</span>
          </p>
        ))}
        {editable ? (
          <form className="stack" onSubmit={(event) => void addShow(event)}>
            <label>
              Venue already on BITRadio
              <select value={venueId} onChange={(event) => setVenueId(event.target.value)}>
                <option value="">Create a new venue</option>
                {venues.map((venue) => (
                  <option key={venue.id} value={venue.id}>{venue.name} · {venue.address}</option>
                ))}
              </select>
            </label>
            {!venueId ? (
              <>
                <label>New venue name<input value={newVenueName} onChange={(event) => setNewVenueName(event.target.value)} required /></label>
                <label>New venue address<input value={newVenueAddress} onChange={(event) => setNewVenueAddress(event.target.value)} required /></label>
                <p className="muted">A venue created here starts unclaimed.</p>
              </>
            ) : null}
            <label>Date<input type="date" value={showDate} onChange={(event) => setShowDate(event.target.value)} required /></label>
            <label>Start time<input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
            <button type="submit">Add show</button>
          </form>
        ) : null}
      </section>

      <section className="panel stack">
        <h2>Listen links</h2>
        {detail.links.map((link) => {
          const src = embedSrc(link.platform, link.url);
          return (
            <div key={link.id}>
              <a href={link.url}>{link.platform}</a>
              {src ? <iframe title={`${link.platform} player`} src={src} height={link.platform === "youtube" ? 220 : 152} allow="encrypted-media" /> : null}
            </div>
          );
        })}
        {editable ? (
          <form className="stack" onSubmit={(event) => void addLink(event)}>
            <label>
              Platform
              <select value={platform} onChange={(event) => setPlatform(event.target.value)}>
                <option value="bandcamp">Bandcamp</option>
                <option value="soundcloud">SoundCloud</option>
                <option value="spotify">Spotify</option>
                <option value="youtube">YouTube</option>
                <option value="apple">Apple Music</option>
              </select>
            </label>
            <label>Link<input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} required /></label>
            <button type="submit">Add listen link</button>
          </form>
        ) : null}
      </section>
    </main>
  );
}
