"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Check, Link2, Upload } from "lucide-react";
import { Artwork, type Kind } from "./Shared";

export type Profile = {
  id: string; name: string; hasPicture: boolean; canEdit: boolean; claimed: boolean;
  bio?: string; address?: string; geocode_label?: string | null;
};
export type Option = { id: string; name: string; address?: string };
export type Update = (action: string, data?: FormData) => Promise<void>;

function EditForm({ action, update, submit, children, disabled = false }: {
  action: string; update: Update; submit: string; children: ReactNode; disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await update(action, data);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t save. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={save} onChange={() => { setSaved(false); setError(""); }}>
      <fieldset className="stack" disabled={busy}>{children}</fieldset>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="row">
        <button disabled={busy || disabled}>{busy ? "Saving…" : submit}</button>
        {saved && <span className="row saved" role="status"><Check />Saved</span>}
      </div>
    </form>
  );
}

export function UploadForm({ image, update, current }: { image: boolean; update: Update; current?: string | null }) {
  const [link, setLink] = useState(false);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [url, setUrl] = useState("");
  const [drag, setDrag] = useState(false);
  const size = image ? 2 : 4;
  const tooLarge = file && file.size > size * 1024 * 1024;
  const label = image ? "Picture" : "MP3 or other audio";
  function choose(next?: File) {
    setFile(next);
    setPreview(image && next && next.size <= size * 1024 * 1024 ? URL.createObjectURL(next) : "");
  }
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const save: Update = async (action, data) => {
    if (!link && file) data?.set("file", file);
    await update(action, data);
    choose();
    setUrl("");
  };
  return (
    <EditForm action={image ? "picture" : "samples"} update={save} submit={image ? "Save picture" : "Add song"}
      disabled={link ? !url : !file || tooLarge}>
      {image && (current || file || url) && <Artwork className="preview" name="?" src={link ? (url.startsWith("https://") ? url : current) : file && !tooLarge ? preview : current} />}
      {!image && <label>Track title<input name="title" maxLength={80} placeholder="Name your recording" /></label>}
      <div className="switch">
        <button type="button" aria-pressed={!link} onClick={() => setLink(false)}><Upload />Upload file</button>
        <button type="button" aria-pressed={link} onClick={() => setLink(true)}><Link2 />Direct link</button>
      </div>
      {link ? (
        <label>Direct {image ? "image" : "audio"} URL
          <input name="sourceUrl" type="url" required placeholder={image ? "https://example.com/photo.jpg" : "https://example.com/song.mp3"}
            value={url} onChange={e => setUrl(e.target.value)} />
        </label>
      ) : (
        <label className={`drop${drag ? " dragging" : ""}`}
          onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); choose(e.dataTransfer.files[0]); }}>
          <input type="file" aria-label={`${label} file`}
            accept={image ? "image/jpeg,image/png,image/webp,image/gif" : "audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/flac,.mp3,.wav,.ogg,.m4a,.aac,.flac"}
            onChange={e => choose(e.target.files?.[0])} />
          <Upload /><strong>{file?.name || "Choose a file or drop it here"}</strong>
          <small>{image ? "JPG, PNG, GIF or WebP" : "MP3, WAV, OGG, M4A, AAC or FLAC"} · Up to {size} MB</small>
          {tooLarge && <span className="error" role="alert">Choose a smaller file.</span>}
        </label>
      )}
      {!image && <label className="row"><input type="checkbox" name="license" value="yes" required /> I have the right to let BITRadio stream this recording.</label>}
    </EditForm>
  );
}

const platforms = { bandcamp: "Bandcamp", soundcloud: "SoundCloud", spotify: "Spotify", youtube: "YouTube", apple: "Apple Music" };
export function platformName(value: string) {
  return platforms[value as keyof typeof platforms] || value;
}

export function LinkForm({ update }: { update: Update }) {
  return (
    <EditForm action="links" submit="Add listen link" update={update}>
      <label>Platform<select name="platform">
        {Object.entries(platforms).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      <label>Link<input name="url" type="url" placeholder="https://" required /></label>
    </EditForm>
  );
}

export function ShowForm({ kind, options, update }: { kind: Kind; options: Option[]; update: Update }) {
  const venue = kind === "artist";
  const [selected, setSelected] = useState(options.length ? "choose" : "");
  const creating = selected === "";
  const label = venue ? "venue" : "artist";
  return (
    <EditForm action="shows" submit="Add show" update={update} disabled={selected === "choose"}>
      <label>{venue ? "Venue" : "Artist"}
        <select name={`${label}Id`} value={selected} onChange={e => setSelected(e.target.value)}>
          <option value="choose" disabled>Choose {venue ? "a venue" : "an artist"}</option>
          <option value="">+ Create a new {label}</option>
          {options.map(item => <option key={item.id} value={item.id}>{item.name}{item.address ? ` · ${item.address}` : ""}</option>)}
        </select>
      </label>
      {creating && <>
        <label>New {label} name<input name={venue ? "newVenueName" : "newArtistName"} required minLength={2} maxLength={80} /></label>
        {venue && <label>New venue address<input name="newVenueAddress" required minLength={5} maxLength={180} /></label>}
        <p>New {label}s start unclaimed.{!venue && " Similar artists will be matched to their existing page."}</p>
      </>}
      <div className="pair">
        <label>Date<input type="date" name="showDate" required /></label>
        <label>Start time<input type="time" name="startTime" /></label>
      </div>
    </EditForm>
  );
}

export function TopSongsForm({ songs, update }: { songs: { id: string; title: string; top_rank: number | null }[]; update: Update }) {
  const initial = (rank: number) => songs.find(song => song.top_rank === rank)?.id ?? "";
  const [first, setFirst] = useState(() => initial(1));
  const [second, setSecond] = useState(() => initial(2));
  const choices = (other: string) => songs.filter(song => song.id !== other)
    .map(song => <option key={song.id} value={song.id}>{song.title}</option>);
  return (
    <EditForm action="top-songs" submit="Save top songs" update={update}>
      <div className="pair">
        <label>Top song 1<select name="first" value={first} onChange={e => setFirst(e.target.value)}>
          <option value="">None</option>{choices(second)}
        </select></label>
        <label>Top song 2<select name="second" value={second} onChange={e => setSecond(e.target.value)}>
          <option value="">None</option>{choices(first)}
        </select></label>
      </div>
    </EditForm>
  );
}

export function DetailsForm({ profile, update }: { profile: Profile; update: Update }) {
  const artist = profile.bio !== undefined;
  return (
    <EditForm action="" submit="Save changes" update={update}>
      <label>{artist ? "Artist" : "Venue"} name<input required minLength={2} maxLength={80} name="name" defaultValue={profile.name} /></label>
      {artist ? (
        <label>Bio<textarea name="bio" defaultValue={profile.bio} rows={5} maxLength={600} placeholder="Introduce the artist…" /></label>
      ) : <>
        <label>Address<input name="address" required minLength={5} maxLength={180} defaultValue={profile.address} /></label>
        <p>{profile.geocode_label ? `Located as ${profile.geocode_label}` : "This address hasn’t been located and won’t appear in nearby shows."}</p>
      </>}
    </EditForm>
  );
}
