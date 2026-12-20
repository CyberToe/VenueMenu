"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft, ArrowUpRight, CalendarDays, Camera, Check, ChevronLeft, ChevronRight, Clock3, Headphones, ImagePlus, Images,
  Link2, Music, Pencil, Plus, Star, Trash2, UserRound,
} from "lucide-react";
import Link from "next/link";
import { embedFor } from "@/lib/audio";
import { Artwork, CalendarTile, dateLabel, isoDate, Modal, picture, SaveArtist, showTime, type Kind } from "./Shared";
import { DetailsForm, LinkForm, PhotoForm, platformName, ShowForm, TopSongsForm, UploadForm, type Profile, type Option, type Update } from "./EditorForms";
import { Track } from "./Playback";

type Schedule = {
  id: string; show_date: string; start_time: string | null;
  venue_id?: string; venue_name?: string; address?: string;
  artist_id?: string; artist_name?: string;
};
type Recording = { id: string; title: string; source_url: string | null; top_rank: number | null };
type ListenLink = { id: string; platform: string; url: string };
type Photo = { id: string; caption: string };
type Data = { profile: Profile; shows: Schedule[]; samples: Recording[]; links: ListenLink[]; photos: Photo[]; options: Option[] };
type Dialog = "picture" | "samples" | "links" | "shows" | "photos";
type Removal = { path: string; label: string; detail: string; image?: string };
type Remove = (removal: Removal) => void;
const MAX_SONGS = 5;
const MAX_PHOTOS = 12;
const titles = { picture: "Profile picture", samples: "Add song", links: "Add listen link", shows: "Add show", photos: "Add photos" };
const tabs: { name: string; Icon: typeof UserRound; only?: Kind }[] = [
  { name: "Profile", Icon: UserRound },
  { name: "Media", Icon: Headphones, only: "artist" },
  { name: "Photos", Icon: Images, only: "venue" },
  { name: "Shows", Icon: CalendarDays },
];

async function getData(kind: Kind, id: string, editing: boolean, signal?: AbortSignal): Promise<Data> {
  const other = kind === "artist" ? "venues" : "artists";
  const [response, options] = await Promise.all([
    fetch(`/api/${kind}s/${id}`, { signal }),
    editing ? fetch(`/api/${other}`, { signal }) : null,
  ]);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Couldn’t load ${kind}.`);
  return {
    profile: data[kind], shows: data.shows, samples: data.samples ?? [], links: data.links ?? [], photos: data.photos ?? [],
    options: options?.ok ? (await options.json())[other] : [],
  };
}

function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="icon delete" aria-label={`Delete ${label}`} title="Delete" onClick={onClick}><Trash2 /></button>;
}

function Viewer({ photos, venue, src, start, close }: {
  photos: Photo[]; venue: string; src: (photo: Photo) => string; start: number; close: () => void;
}) {
  const [index, setIndex] = useState(start);
  const photo = photos[index];
  const many = photos.length > 1;
  const count = photos.length;
  const step = (by: number) => setIndex(i => (i + by + count) % count);
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.key === "ArrowLeft") setIndex(i => (i - 1 + count) % count);
      if (event.key === "ArrowRight") setIndex(i => (i + 1) % count);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [count]);
  return (
    <Modal title={photo.caption || venue} close={close}>
      <div className="viewer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src(photo)} alt={photo.caption || `${venue} photo ${index + 1}`} />
        {many && <div className="spread">
          <button type="button" className="icon" aria-label="Previous photo" onClick={() => step(-1)}><ChevronLeft /></button>
          <span aria-live="polite">{index + 1} of {photos.length}</span>
          <button type="button" className="icon" aria-label="Next photo" onClick={() => step(1)}><ChevronRight /></button>
        </div>}
      </div>
    </Modal>
  );
}

function Gallery({ id, name, photos, editing, add, remove }: {
  id: string; name: string; photos: Photo[]; editing: boolean; add: () => void; remove: Remove;
}) {
  const [open, setOpen] = useState<number>();
  const src = (photo: Photo) => `/api/venues/${id}/photos/${photo.id}`;
  const full = photos.length >= MAX_PHOTOS;
  return (
    <section className="panel stack">
      <div className="spread">
        <h2>Photos{editing && <span className="count">{photos.length} of {MAX_PHOTOS}</span>}</h2>
        {editing && <button onClick={add} disabled={full}><ImagePlus />Add photos</button>}
      </div>
      {editing && <p>{full ? `You’ve reached the ${MAX_PHOTOS}-photo limit. Delete a photo to add another.` :
        "Show off the room, the stage and the crowd. You can add several photos at once."}</p>}
      {!photos.length && <p className="empty"><Images />No photos yet</p>}
      {photos.length > 0 && (
        <ul className="gallery">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <button type="button" className="thumb" onClick={() => setOpen(i)}
                aria-label={`Open ${photo.caption || `photo ${i + 1}`}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src(photo)} alt="" loading="lazy" />
              </button>
              {photo.caption && <p>{photo.caption}</p>}
              {editing && <DeleteButton label={photo.caption || `photo ${i + 1}`}
                onClick={() => remove({ path: `photos/${photo.id}`, label: "photo", detail: photo.caption, image: src(photo) })} />}
            </li>
          ))}
        </ul>
      )}
      {open !== undefined && photos[open] && <Viewer photos={photos} venue={name} src={src} start={open} close={() => setOpen(undefined)} />}
    </section>
  );
}

function Dates({ shows, editing, add, remove }: { shows: Schedule[]; editing: boolean; add: () => void; remove: Remove }) {
  const dates = shows.filter(show => editing || show.show_date >= isoDate())
    .sort((a, b) => a.show_date.localeCompare(b.show_date) || (a.start_time || "").localeCompare(b.start_time || ""));
  return (
    <section className="panel stack">
      <div className="spread">
        <h2>{editing ? "Shows" : "Upcoming shows"}</h2>
        {editing && <button onClick={add}><Plus />Add show</button>}
      </div>
      {!dates.length && <p>{editing ? "No shows scheduled yet." : "No upcoming shows."}</p>}
      <div>
        {dates.map(show => {
          const name = show.venue_name || show.artist_name || "show";
          const day = dateLabel(show.show_date, { weekday: "short", year: "numeric", month: "short", day: "numeric" });
          return (
            <div className={editing ? "date-row editable" : "date-row"} key={show.id}>
              <CalendarTile date={show.show_date} />
              <div>
                <Link href={show.venue_id ? `/venue/${show.venue_id}` : `/artist/${show.artist_id}`}>
                  <strong>{name}</strong>
                </Link>
                {show.address && <p>{show.address}</p>}
              </div>
              <div className="when">
                {day}
                <p><Clock3 />{showTime(show.start_time)}</p>
              </div>
              {editing && <DeleteButton label={`show at ${name} on ${day}`}
                onClick={() => remove({ path: `shows/${show.id}`, label: "show", detail: `${name} · ${day}` })} />}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Media({ data, editing, open, remove, update }: {
  data: Data; editing: boolean; open: (item: Dialog) => void; remove: Remove; update: Update;
}) {
  const full = data.samples.length >= MAX_SONGS;
  return (
    <div className="stack">
      {(editing || data.samples.length > 0) && (
        <section className="panel stack">
          <div className="spread">
            <h2>Songs{editing && <span className="count">{data.samples.length} of {MAX_SONGS}</span>}</h2>
            {editing && <button onClick={() => open("samples")} disabled={full}><Plus />Add song</button>}
          </div>
          {editing && <p>{full ? `You’ve reached the ${MAX_SONGS}-song limit. Delete a song to add another.` :
            `Upload an MP3 or link a direct audio file. Each artist can have up to ${MAX_SONGS} songs.`}</p>}
          {!data.samples.length && <p className="empty"><Music />No songs yet</p>}
          <div>
            {data.samples.map(sample => (
              <Track key={sample.id} title={sample.title} src={sample.source_url || `/api/samples/${sample.id}/audio`}
                tag={sample.top_rank && <span className="top-tag"><Star fill="currentColor" />Top song</span>}>
                {editing && <DeleteButton label={`song ${sample.title}`}
                  onClick={() => remove({ path: `samples/${sample.id}`, label: "song", detail: sample.title })} />}
              </Track>
            ))}
          </div>
        </section>
      )}
      {editing && data.samples.length > 0 && (
        <section className="panel stack">
          <h2>Top songs</h2>
          <p>Your top two songs appear on your radio listings. The station plays one of them at random.</p>
          <TopSongsForm key={data.samples.map(sample => sample.id).sort().join()} songs={data.samples} update={update} />
        </section>
      )}
      {(editing || data.links.length > 0) && (
        <section className="panel stack">
          <div className="spread">
            <h2>Listen links</h2>
            {editing && <button className="outline" onClick={() => open("links")}><Link2 />Add listen link</button>}
          </div>
          {!data.links.length && <p>Link your music on Bandcamp, SoundCloud, Spotify, YouTube or Apple Music.</p>}
          {data.links.map(link => {
            const src = embedFor(link.platform, link.url);
            const platform = platformName(link.platform);
            return (
              <div className="listen" key={link.id}>
                <div className="spread">
                  <a className="row" href={link.url} target="_blank" rel="noopener noreferrer">{platform}<ArrowUpRight /></a>
                  {editing && <DeleteButton label={`${platform} link`}
                    onClick={() => remove({ path: `links/${link.id}`, label: "listen link", detail: link.url })} />}
                </div>
                {src && <details>
                  <summary>Show player</summary>
                  <iframe loading="lazy" title={`${platform} player`} src={src} height={link.platform === "youtube" ? 280 : 152} allow="encrypted-media" />
                </details>}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

export function ProfilePage({ id, kind, editing }: { id: string; kind: Kind; editing: boolean }) {
  const [data, setData] = useState<Data>();
  const [tab, setTab] = useState<string>("Profile");
  const [dialog, setDialog] = useState<Dialog>();
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [removal, setRemoval] = useState<Removal>();
  const [deleting, setDeleting] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const artist = kind === "artist";
  const url = `/${kind}/${id}`;
  const api = `/api/${kind}s/${id}`;
  useEffect(() => {
    const controller = new AbortController();
    getData(kind, id, editing, controller.signal).then(setData).catch(err => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [kind, id, editing]);

  async function send(action: string, fields?: FormData) {
    const multipart = action === "picture" || action === "samples" || action === "photos";
    const response = await fetch(action ? `${api}/${action}` : api, {
      method: action ? "POST" : "PATCH",
      headers: multipart ? undefined : { "content-type": "application/json" },
      body: multipart ? fields : JSON.stringify(Object.fromEntries(fields || [])),
    });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Couldn’t save your changes.");
  }
  async function finishPhotos() {
    setDialog(undefined);
    setError("");
    await reload();
  }
  const update: Update = async (action, fields) => {
    await send(action, fields);
    setDialog(undefined);
    setError("");
    if (action === "picture") setVersion(Date.now());
    await reload();
  };
  async function reload() {
    try {
      setData(await getData(kind, id, editing));
    } catch {
      setError("Changes saved. Refresh to load the latest version.");
    }
  }
  async function confirmRemoval() {
    if (!removal) return;
    setDeleting(true);
    setRemoveError("");
    try {
      const response = await fetch(`${api}/${removal.path}`, { method: "DELETE" });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Couldn’t delete this ${removal.label}.`);
      setRemoval(undefined);
      setError("");
      await reload();
    } catch (err) {
      setRemoveError(err instanceof Error ? err.message : `Couldn’t delete this ${removal.label}.`);
    } finally {
      setDeleting(false);
    }
  }
  function askRemoval(item: Removal) {
    setRemoveError("");
    setRemoval(item);
  }
  async function claim() {
    setClaiming(true);
    try { await update("claim"); }
    catch (err) { setError(err instanceof Error ? err.message : "Couldn’t claim the page."); }
    finally { setClaiming(false); }
  }

  if (!data) return <main className="frame"><p role="status">{error || `Loading ${kind}…`}</p></main>;
  const { profile } = data;
  const src = picture(kind, profile);
  const portrait = src && version ? `${src}?v=${version}` : src;
  const edit = editing && profile.canEdit;
  const schedule = <Dates shows={data.shows} editing={edit} add={() => setDialog("shows")} remove={askRemoval} />;
  const media = <Media data={data} editing={edit} open={setDialog} remove={askRemoval} update={update} />;
  const gallery = <Gallery id={id} name={profile.name} photos={data.photos} editing={edit} add={() => setDialog("photos")} remove={askRemoval} />;

  return (
    <main className="frame stack studio">
      <div className="spread">
        <Link href={`/${kind}`} className="row back"><ArrowLeft />{artist ? "Artists" : "Venues"}</Link>
        {edit ? <Link href={url} className="button outline">View page<ArrowUpRight /></Link> :
          profile.canEdit && <Link className="button outline" href={`${url}?edit=1`}><Pencil />Edit {kind}</Link>}
      </div>
      <section className="profile-banner">
        <Artwork src={portrait} name={profile.name} />
        <div>
          <div className="eyebrow">{artist ? "Artist" : "Venue"} {edit ? "studio" : "profile"}</div>
          <h1>{profile.name}</h1>
          {edit ? <div className="row metadata">
            {profile.claimed ? <span><Check />Claimed</span> :
              <button className="text-button" onClick={claim} disabled={claiming}>{artist ? "Claim this artist page" : "Claim this venue"}</button>}
            {artist && <span><Music />{data.samples.length} {data.samples.length === 1 ? "song" : "songs"}</span>}
            <span><CalendarDays />{data.shows.length} {data.shows.length === 1 ? "show" : "shows"}</span>
          </div> : <p>{profile.bio || profile.address}</p>}
        </div>
        {artist && <SaveArtist artist={profile} />}
      </section>
      {error && <p role="alert" className="error">{error}</p>}
      {edit ? (
        <>
          <div className="tabs" role="group" aria-label="Editor sections">
            {tabs.filter(item => !item.only || item.only === kind).map(({ Icon, name }) => (
              <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}><Icon />{name}</button>
            ))}
          </div>
          <div hidden={tab !== "Profile"}>
            <div className="profile-grid">
              <section className="stack panel portrait-panel">
                <h2>Profile picture</h2>
                <Artwork src={portrait} name={profile.name} />
                <button className="outline" onClick={() => setDialog("picture")}><Camera />{src ? "Change picture" : "Add picture"}</button>
              </section>
              <section className="stack panel">
                <h2>{artist ? "Artist" : "Venue"} details</h2>
                <DetailsForm profile={profile} update={update} />
              </section>
            </div>
          </div>
          {tab === "Media" && media}
          {tab === "Photos" && gallery}
          {tab === "Shows" && schedule}
        </>
      ) : (
        <>
          {schedule}
          {artist && (data.samples.length || data.links.length) ? media : null}
          {!artist && data.photos.length > 0 && gallery}
        </>
      )}
      {dialog && (
        <Modal title={titles[dialog]} close={() => setDialog(undefined)}>
          {dialog === "photos" ? <PhotoForm room={MAX_PHOTOS - data.photos.length} upload={data => send("photos", data)} done={finishPhotos} /> :
            dialog === "links" ? <LinkForm update={update} /> :
            dialog === "shows" ? <ShowForm kind={kind} options={data.options} update={update} /> :
            <UploadForm image={dialog === "picture"} current={portrait} update={update} />}
        </Modal>
      )}
      {removal && (
        <Modal title={`Delete ${removal.label}?`} close={() => { if (!deleting) setRemoval(undefined); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {removal.image && <img className="confirm-image" src={removal.image} alt="" />}
          {removal.detail && <p className="confirm-detail">{removal.detail}</p>}
          <p>This can’t be undone.{removal.label === "show" && " The show will also disappear from the other page and the radio."}</p>
          {removeError && <p role="alert" className="error">{removeError}</p>}
          <div className="row confirm-actions">
            <button type="button" className="outline" onClick={() => setRemoval(undefined)} disabled={deleting}>Cancel</button>
            <button type="button" className="danger" onClick={confirmRemoval} disabled={deleting}>
              <Trash2 />{deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}
