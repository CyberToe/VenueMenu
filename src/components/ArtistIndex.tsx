"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Artist = { id: string; name: string; bio: string; claimed: boolean; sampleCount: number };
type Match = { id: string; name: string; claimed: boolean };

export function ArtistIndex() {
  const [artists, setArtists] = useState<Artist[]>([]);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [error, setError] = useState("");
  const [confirmDifferent, setConfirmDifferent] = useState(false);

  async function load() {
    const response = await fetch("/api/artists");
    const data = await response.json();
    setArtists(data.artists ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function checkName(value: string) {
    setName(value);
    setConfirmDifferent(false);
    if (value.trim().length < 2) {
      setMatches([]);
      return;
    }
    const response = await fetch(`/api/artists?similar=${encodeURIComponent(value)}`);
    const data = await response.json();
    setMatches(data.matches ?? []);
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/artists", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, bio, confirmDifferent }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "The artist could not be created.");
      setMatches(data.matches ?? matches);
      return;
    }
    window.location.href = `/artist/${data.id}`;
  }

  const blocked = matches.some((match) => match.claimed);

  return (
    <main className="stack">
      <div>
        <h1>Artists</h1>
        <p className="lede">Create an artist page, or open one that already exists. A claimed page cannot be duplicated.</p>
      </div>

      <form className="panel stack" onSubmit={(event) => void create(event)}>
        <label>
          Artist name
          <input value={name} onChange={(event) => void checkName(event.target.value)} required />
        </label>
        <label>
          Bio
          <textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={3} />
        </label>
        {matches.length > 0 ? (
          <div className="card">
            <strong>Similar artist pages</strong>
            {matches.map((match) => (
              <p key={match.id}>
                <Link href={`/artist/${match.id}`}>{match.name}</Link>{" "}
                <span className="badge">{match.claimed ? "Claimed" : "Unclaimed"}</span>
                {!match.claimed ? (
                  <>
                    {" "}
                    <Link href={`/artist/${match.id}?edit=1`}>Claim this page</Link>
                  </>
                ) : null}
              </p>
            ))}
            {blocked ? (
              <p className="error">A claimed artist already uses a similar name, so a duplicate cannot be created.</p>
            ) : (
              <label className="row">
                <input
                  type="checkbox"
                  checked={confirmDifferent}
                  onChange={(event) => setConfirmDifferent(event.target.checked)}
                />
                This is a different artist
              </label>
            )}
          </div>
        ) : null}
        {error ? <p className="error">{error}</p> : null}
        <button type="submit" disabled={blocked || (matches.length > 0 && !confirmDifferent)}>
          Create artist
        </button>
      </form>

      <div className="list">
        {artists.map((artist) => (
          <article className="card show" key={artist.id}>
            <div>
              <Link href={`/artist/${artist.id}`}>
                <strong>{artist.name}</strong>
              </Link>{" "}
              <Link href={`/artist/${artist.id}?edit=1`}>Edit</Link>
              <div className="muted">{artist.bio || "No bio yet."}</div>
            </div>
            <span className="badge">{artist.claimed ? "Claimed" : "Unclaimed"}</span>
          </article>
        ))}
      </div>
    </main>
  );
}
