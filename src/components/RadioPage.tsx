"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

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
  sample_id: string | null;
  sample_title: string | null;
  sample_kind: string | null;
  sample_url: string | null;
  picture_url: string | null;
  has_upload: boolean;
};

function isoDate(offsetDays: number) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function sampleSrc(show: Show) {
  if (!show.sample_id) return null;
  if (show.sample_kind === "url" && show.sample_url) return show.sample_url;
  return `/api/samples/${show.sample_id}/audio`;
}

function pictureSrc(show: Show) {
  if (show.picture_url) return show.picture_url;
  if (show.has_upload) return `/api/artists/${show.artist_id}/picture`;
  return null;
}

function venuePictureSrc(show: Show) {
  if (show.venue_picture_url) return show.venue_picture_url;
  if (show.venue_has_upload) return `/api/venues/${show.venue_id}/picture`;
  return null;
}

function formatWhen(show: Show) {
  const [year, month, day] = show.show_date.split("-").map(Number);
  const label = new Date(year, month - 1, day).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return show.start_time ? `${label} at ${show.start_time}` : label;
}

export function RadioPage() {
  const [place, setPlace] = useState("Toronto");
  const [radiusKm, setRadiusKm] = useState(40);
  const [from, setFrom] = useState(isoDate(0));
  const [to, setTo] = useState(isoDate(30));
  const [locationLabel, setLocationLabel] = useState("");
  const [shows, setShows] = useState<Show[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [queueIndex, setQueueIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const queue = useMemo(() => {
    const seen = new Set<string>();
    return shows.filter((show) => {
      if (!sampleSrc(show) || seen.has(show.artist_id)) return false;
      seen.add(show.artist_id);
      return true;
    });
  }, [shows]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const src = queue[queueIndex] ? sampleSrc(queue[queueIndex]) : null;
    if (!src) {
      if (audio.hasAttribute("src")) {
        audio.removeAttribute("src");
        audio.load();
      }
      return;
    }
    if (audio.getAttribute("src") === src) return;
    audio.src = src;
    audio.load();
  }, [queue, queueIndex]);

  const current = queue[queueIndex];
  const currentShows = current
    ? shows
        .filter((show) => show.artist_id === current.artist_id)
        .sort((a, b) => a.show_date.localeCompare(b.show_date) || (a.start_time ?? "").localeCompare(b.start_time ?? ""))
    : [];
  const currentPicture = current ? pictureSrc(current) : null;

  async function search(lat: number, lng: number, label: string) {
    setBusy(true);
    setError("");
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radiusKm: String(radiusKm),
      from,
      to,
    });
    const response = await fetch(`/api/radio?${params}`);
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "The radio list could not be loaded.");
      return;
    }
    setLocationLabel(label);
    setShows(data.shows);
    setQueueIndex(0);
    setPlaying(false);
  }

  async function searchPlace() {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/geocode?q=${encodeURIComponent(place)}`);
    const data = await response.json();
    if (!response.ok) {
      setBusy(false);
      setError(data.error || "That place could not be located.");
      return;
    }
    await search(data.lat, data.lng, data.label);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("This browser cannot share a location. Enter a city or postal code.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void search(position.coords.latitude, position.coords.longitude, "Your location");
      },
      () => {
        setBusy(false);
        setError("Location permission was denied. Enter a city, address, or postal code.");
      },
    );
  }

  function playQueue(index: number) {
    const show = queue[index];
    const src = show ? sampleSrc(show) : null;
    if (!src || !audioRef.current) return;
    setQueueIndex(index);
    if (audioRef.current.getAttribute("src") !== src) {
      audioRef.current.src = src;
    } else if (!audioRef.current.paused) {
      audioRef.current.currentTime = 0;
    }
    void audioRef.current.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
    });
    setPlaying(true);
  }

  return (
    <main>
      <h1>Artists playing near you</h1>
      <p className="lede">
        Filter by place, radius, and dates. The station plays samples artists uploaded or linked as
        direct audio files. The listings below start with sample Toronto shows so the radio has
        something to play.
      </p>

      <section className="panel grid filters">
        <label>
          City, address, or postal code
          <input value={place} onChange={(event) => setPlace(event.target.value)} />
        </label>
        <label>
          Radius (km)
          <input
            type="number"
            min={1}
            max={250}
            value={radiusKm}
            onChange={(event) => setRadiusKm(Number(event.target.value))}
          />
        </label>
        <label>
          From
          <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
        <div className="row">
          <button type="button" onClick={() => void searchPlace()} disabled={busy}>
            Find shows
          </button>
          <button type="button" className="secondary" onClick={useMyLocation} disabled={busy}>
            Use my location
          </button>
        </div>
      </section>

      {error ? <p className="error">{error}</p> : null}

      <section className="panel player">
        {current ? (
          <div className="now">
            {currentPicture ? <img className="portrait" alt="" src={currentPicture} /> : <span className="portrait empty" />}
            <div>
              <p className="muted">{playing ? "Now playing" : "Ready to play"}</p>
              <h2>
                <Link href={`/artist/${current.artist_id}`}>{current.artist_name}</Link>
              </h2>
              <p>{current.sample_title}</p>
              <ul className="dates">
                {currentShows.map((show) => (
                  <li key={show.show_id}>
                    {venuePictureSrc(show) ? (
                      <img className="venue-thumb" alt="" src={venuePictureSrc(show) ?? ""} />
                    ) : (
                      <span className="venue-thumb empty" />
                    )}
                    <span>
                      <Link href={`/venue/${show.venue_id}`}>{show.venue_name}</Link>
                      <span className="muted">
                        {" "}
                        · {formatWhen(show)} · {show.address}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
        <div className="row">
          <button type="button" onClick={() => playQueue(queueIndex)} disabled={queue.length === 0}>
            {playing ? "Restart station" : "Play radio"}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={queue.length === 0}
            onClick={() => playQueue((queueIndex + 1) % queue.length)}
          >
            Next artist
          </button>
          {current ? null : <span>Find shows to start the station.</span>}
        </div>
        <audio
          ref={audioRef}
          preload="auto"
          controls
          onEnded={() => {
            if (queue.length === 0) return;
            playQueue((queueIndex + 1) % queue.length);
          }}
          onPause={() => setPlaying(false)}
          onPlay={() => setPlaying(true)}
        />
      </section>

      {locationLabel ? <p className="muted">Showing shows near {locationLabel}.</p> : null}

      <div className="list">
        {shows.map((show) => (
          <article className="card show" key={show.show_id}>
            {pictureSrc(show) ? <img className="thumb" alt="" src={pictureSrc(show) ?? ""} /> : <span className="thumb empty" />}
            <div>
              <Link href={`/artist/${show.artist_id}`}>
                <strong>{show.artist_name}</strong>
              </Link>
              <div className="muted">
                {show.show_date}
                {show.start_time ? ` · ${show.start_time}` : ""}
              </div>
              <div className="where">
                {venuePictureSrc(show) ? (
                  <img className="venue-thumb" alt="" src={venuePictureSrc(show) ?? ""} />
                ) : null}
                <span>
                  <Link href={`/venue/${show.venue_id}`}>{show.venue_name}</Link>
                  <span className="muted"> · {show.address} · {show.distanceKm.toFixed(1)} km</span>
                </span>
              </div>
            </div>
            {sampleSrc(show) ? (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  const index = queue.findIndex((item) => item.artist_id === show.artist_id);
                  playQueue(index < 0 ? 0 : index);
                }}
              >
                Play sample
              </button>
            ) : (
              <span className="badge">No sample yet</span>
            )}
          </article>
        ))}
      </div>

      {shows.length === 0 && locationLabel ? <p>No shows match those filters.</p> : null}
    </main>
  );
}
