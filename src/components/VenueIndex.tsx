"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Venue = { id: string; name: string; address: string; claimed: boolean; located: boolean };
type Match = { id: string; name: string; address: string; claimed: boolean };

export function VenueIndex() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [error, setError] = useState("");
  const [confirmDifferent, setConfirmDifferent] = useState(false);

  async function load() {
    const response = await fetch("/api/venues");
    const data = await response.json();
    setVenues(data.venues ?? []);
  }

  useEffect(() => {
    void load();
  }, []);

  async function check(nextName: string, nextAddress: string) {
    setConfirmDifferent(false);
    if (nextName.trim().length < 2) {
      setMatches([]);
      return;
    }
    const params = new URLSearchParams({ similar: nextName, address: nextAddress });
    const response = await fetch(`/api/venues?${params}`);
    const data = await response.json();
    setMatches(data.matches ?? []);
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/venues", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, address, confirmDifferent }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "The venue could not be created.");
      setMatches(data.matches ?? matches);
      return;
    }
    window.location.href = `/venue/${data.id}`;
  }

  const blocked = matches.some((match) => match.claimed);

  return (
    <main className="stack">
      <div>
        <h1>Venues</h1>
        <p className="lede">Create a venue with a name and address, or open one that is already listed.</p>
      </div>

      <form className="panel stack" onSubmit={(event) => void create(event)}>
        <label>
          Venue name
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              void check(event.target.value, address);
            }}
            required
          />
        </label>
        <label>
          Address
          <input
            value={address}
            onChange={(event) => {
              setAddress(event.target.value);
              void check(name, event.target.value);
            }}
            required
          />
        </label>
        {matches.length > 0 ? (
          <div className="card">
            <strong>Similar venues</strong>
            {matches.map((match) => (
              <p key={match.id}>
                <Link href={`/venue/${match.id}`}>
                  {match.name} · {match.address}
                </Link>{" "}
                <span className="badge">{match.claimed ? "Claimed" : "Unclaimed"}</span>
              </p>
            ))}
            {blocked ? (
              <p className="error">A claimed venue already matches, so a duplicate cannot be created.</p>
            ) : (
              <label className="row">
                <input
                  type="checkbox"
                  checked={confirmDifferent}
                  onChange={(event) => setConfirmDifferent(event.target.checked)}
                />
                This is a different venue
              </label>
            )}
          </div>
        ) : null}
        {error ? <p className="error">{error}</p> : null}
        <button type="submit" disabled={blocked || (matches.length > 0 && !confirmDifferent)}>
          Create venue
        </button>
      </form>

      <div className="list">
        {venues.map((venue) => (
          <article className="card show" key={venue.id}>
            <div>
              <Link href={`/venue/${venue.id}`}>
                <strong>{venue.name}</strong>
              </Link>{" "}
              <Link href={`/venue/${venue.id}?edit=1`}>Edit</Link>
              <div className="muted">{venue.address}</div>
            </div>
            <span className="badge">{venue.claimed ? "Claimed" : "Unclaimed"}</span>
          </article>
        ))}
      </div>
    </main>
  );
}
