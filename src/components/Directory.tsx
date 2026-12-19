"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Music, Pencil, Plus, Search } from "lucide-react";
import { Artwork, Modal, picture, SaveArtist, type Kind } from "./Shared";

type Entry = {
  id: string;
  name: string;
  claimed: boolean;
  hasPicture: boolean;
  address?: string;
  bio?: string;
  located?: boolean;
  sampleCount?: number;
};

function CreateEntry({ kind, close }: { kind: Kind; close: () => void }) {
  const router = useRouter();
  const [matches, setMatches] = useState<Entry[]>([]);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const url = `/api/${kind}s`;

  useEffect(() => {
    if (name.trim().length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams({ similar: name, address });
        const response = await fetch(`${url}?${query}`, { signal: controller.signal });
        if (response.ok) setMatches((await response.json()).matches);
      } catch { /* The create endpoint also checks for duplicates. */ }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [name, address, url]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const bio = new FormData(event.currentTarget).get("bio");
    try {
      const response = await fetch(url, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, address, bio: bio || "", confirmDifferent: confirmed }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.matches) setMatches(data.matches);
        throw new Error(data.error || `Couldn’t create ${kind}.`);
      }
      router.push(`/${kind}/${data.id}?edit=1`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
      setSaving(false);
    }
  }
  function change(setter: (s: string) => void, value: string) {
    setter(value);
    setMatches([]);
    setConfirmed(false);
    setError("");
  }
  return (
    <Modal title={`Add ${kind}`} close={close}>
      <form className="stack" onSubmit={submit}>
        <label>{kind === "artist" ? "Artist" : "Venue"} name
          <input required minLength={2} maxLength={80} value={name} onChange={e => change(setName, e.target.value)} />
        </label>
        {kind === "artist" ? <label>Bio<textarea name="bio" rows={4} maxLength={600} /></label> : (
          <label>Address<input required minLength={5} maxLength={180} value={address} onChange={e => change(setAddress, e.target.value)} /></label>
        )}
        {matches.length > 0 && (
          <div className="stack similar">
            <strong>Similar {kind}s</strong>
            {matches.map(item => <Link key={item.id} href={`/${kind}/${item.id}?edit=1`}>{item.name} {item.address} · Edit</Link>)}
            <label className="row"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />This is a different {kind}</label>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={saving || (matches.length > 0 && !confirmed)}>{saving ? "Creating…" : `Create ${kind}`}</button>
      </form>
    </Modal>
  );
}

export function Directory({ kind }: { kind: Kind }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Loading…");
  const artist = kind === "artist";
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/${kind}s`, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      setEntries((await response.json())[`${kind}s`]);
      setStatus("");
    }).catch(() => { if (!controller.signal.aborted) setStatus(`Couldn’t load ${kind}s. Refresh to try again.`); });
    return () => controller.abort();
  }, [kind]);
  const results = entries.filter(item => `${item.name} ${item.address || ""}`.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <main className="frame stack directory">
      <div className="spread">
        <h1>{artist ? "Artists" : "Venues"}</h1>
        <button onClick={() => setOpen(true)}><Plus />Add {kind}</button>
      </div>
      <label className="search">
        <Search /><input type="search" aria-label={`Search ${kind}s`} placeholder={`Search ${kind}s`} value={search} onChange={e => setSearch(e.target.value)} />
      </label>
      {!results.length && <p role="status">{status || (search ? `No matching ${kind}s.` : `No ${kind}s yet.`)}</p>}
      <div className="cards">
        {results.map(entry => (
          <article className="directory-card" key={entry.id}>
            <Link href={`/${kind}/${entry.id}`}>
              <Artwork src={picture(kind, entry)} name={entry.name} />
              <h3>{entry.name}</h3>
            </Link>
            {artist && <SaveArtist artist={entry} />}
            <p>{artist ? entry.bio || "No bio yet" : entry.address}</p>
            <div className="spread">
              <span className="row muted">
                {artist ? <><Music />{entry.sampleCount} {entry.sampleCount === 1 ? "sample" : "samples"}</> :
                  <><MapPin />{entry.located ? "On the map" : "Unlocated"}</>}
              </span>
              <Link className="button outline" aria-label={`Edit ${entry.name}`} href={`/${kind}/${entry.id}?edit=1`}><Pencil />Edit</Link>
            </div>
            {!entry.claimed && <span className="badge">Unclaimed</span>}
          </article>
        ))}
      </div>
      {open && <CreateEntry kind={kind} close={() => setOpen(false)} />}
    </main>
  );
}
