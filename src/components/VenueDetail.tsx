"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Detail = {
  venue: {
    id: string;
    name: string;
    address: string;
    geocode_label: string | null;
    hasPicture: boolean;
    pictureUrl: string | null;
    claimed: boolean;
    mine: boolean;
    canEdit: boolean;
  };
  shows: Array<{ id: string; show_date: string; start_time: string | null; artist_id: string; artist_name: string }>;
};

type Artist = { id: string; name: string };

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

export function VenueDetail({ id, editing = false }: { id: string; editing?: boolean }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [artistId, setArtistId] = useState("");
  const [newArtistName, setNewArtistName] = useState("");
  const [showDate, setShowDate] = useState("");
  const [startTime, setStartTime] = useState("");

  async function load() {
    const [venueResponse, artistResponse] = await Promise.all([fetch(`/api/venues/${id}`), fetch("/api/artists")]);
    const venueData = await venueResponse.json();
    const artistData = await artistResponse.json();
    if (!venueResponse.ok) {
      setError(venueData.error || "Venue not found.");
      return;
    }
    setDetail(venueData);
    setName(venueData.venue.name);
    setAddress(venueData.venue.address);
    setArtists(artistData.artists ?? []);
  }

  useEffect(() => {
    void load();
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/venues/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, address }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Could not save.");
    else await load();
  }

  async function claim() {
    const response = await fetch(`/api/venues/${id}/claim`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) setError(data.error || "Could not claim this venue.");
    else await load();
  }

  async function addPicture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const response = await fetch(`/api/venues/${id}/picture`, {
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

  async function addShow(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch(`/api/venues/${id}/shows`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        artistId: artistId || undefined,
        newArtistName,
        showDate,
        startTime,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not add the show.");
      return;
    }
    setNewArtistName("");
    await load();
  }

  if (!detail) return <main><p>{error || "Loading venue…"}</p></main>;
  const editable = detail.venue.canEdit;
  const upcoming = detail.shows
    .filter((show) => show.show_date >= todayIso())
    .sort((a, b) => a.show_date.localeCompare(b.show_date) || (a.start_time ?? "").localeCompare(b.start_time ?? ""));
  const picture = detail.venue.hasPicture
    ? detail.venue.pictureUrl || `/api/venues/${detail.venue.id}/picture`
    : null;

  if (!editing) {
    return (
      <main className="stack">
        <p className="muted"><Link href="/">Radio</Link></p>
        <section className="profile">
          {picture ? <img className="portrait" alt="" src={picture} /> : null}
          <div>
            <h1>{detail.venue.name}</h1>
            <p>{detail.venue.address}</p>
          </div>
        </section>
        <section className="panel stack">
          <h2>Upcoming shows</h2>
          {upcoming.length === 0 ? <p className="muted">No upcoming shows.</p> : null}
          {upcoming.map((show) => (
            <p key={show.id}>
              <strong>{formatShowDate(show.show_date, show.start_time)}</strong>
              {" · "}
              <Link href={`/artist/${show.artist_id}`}>{show.artist_name}</Link>
            </p>
          ))}
        </section>
        {editable ? <p><Link href={`/venue/${detail.venue.id}?edit=1`}>Edit this page</Link></p> : null}
      </main>
    );
  }

  return (
    <main className="stack">
      <div>
        <p className="muted"><Link href="/venue">Venues</Link></p>
        <h1>{detail.venue.name}</h1>
        <p className="muted">{detail.venue.address}</p>
        {detail.venue.geocode_label ? <p className="muted">Located as {detail.venue.geocode_label}</p> : <p className="muted">This address has not been located yet, so it will not appear in radius search.</p>}
        <p><span className="badge">{detail.venue.claimed ? (detail.venue.mine ? "Claimed by you" : "Claimed") : "Unclaimed"}</span></p>
        {!detail.venue.claimed ? <button type="button" onClick={() => void claim()}>Claim this venue</button> : null}
      </div>
      {error ? <p className="error">{error}</p> : null}

      <form className="panel stack" onSubmit={(event) => void save(event)}>
        <label>Name<input value={name} onChange={(event) => setName(event.target.value)} disabled={!editable} /></label>
        <label>Address<input value={address} onChange={(event) => setAddress(event.target.value)} disabled={!editable} /></label>
        {editable ? <button type="submit">Save venue</button> : <p className="muted">Only the person who claimed this venue can edit it.</p>}
      </form>

      <section className="panel stack">
        <h2>Picture</h2>
        <p className="muted">This picture shows on the radio next to the date and place when an artist is playing here.</p>
        {detail.venue.hasPicture ? (
          <img
            className="portrait"
            alt=""
            src={detail.venue.pictureUrl || `/api/venues/${detail.venue.id}/picture`}
          />
        ) : (
          <p className="muted">No picture yet.</p>
        )}
        {editable ? (
          <form className="stack" onSubmit={(event) => void addPicture(event)}>
            <label>Picture file<input name="file" type="file" accept="image/jpeg,image/png,image/gif,image/webp" /></label>
            <label>Or direct picture link<input name="sourceUrl" placeholder="https://example.com/venue.jpg" /></label>
            <button type="submit">Save picture</button>
          </form>
        ) : null}
      </section>

      <section className="panel stack">
        <h2>Shows</h2>
        {detail.shows.map((show) => (
          <p key={show.id}>
            {show.show_date}{show.start_time ? ` · ${show.start_time}` : ""} · <Link href={`/artist/${show.artist_id}`}>{show.artist_name}</Link>
          </p>
        ))}
        {editable ? (
          <form className="stack" onSubmit={(event) => void addShow(event)}>
            <label>
              Artist already on BITRadio
              <select value={artistId} onChange={(event) => setArtistId(event.target.value)}>
                <option value="">Create a new artist</option>
                {artists.map((artist) => (
                  <option key={artist.id} value={artist.id}>{artist.name}</option>
                ))}
              </select>
            </label>
            {!artistId ? (
              <>
                <label>New artist name<input value={newArtistName} onChange={(event) => setNewArtistName(event.target.value)} required /></label>
                <p className="muted">A new artist created here starts unclaimed. A similar existing artist is used instead of a duplicate.</p>
              </>
            ) : null}
            <label>Date<input type="date" value={showDate} onChange={(event) => setShowDate(event.target.value)} required /></label>
            <label>Start time<input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
            <button type="submit">Add show</button>
          </form>
        ) : null}
      </section>
    </main>
  );
}
