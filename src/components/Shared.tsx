"use client";

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AudioLines, Heart, MapPin, MicVocal, Radio, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type Kind = "artist" | "venue";
type Artist = { id: string; name: string; hasPicture: boolean };

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={heading} onCancel={close}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="stack modal-body">
        <div className="spread">
          <h2 id={heading}>{title}</h2>
          <button type="button" className="icon" aria-label="Close" onClick={close}><X /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Artwork({ src, name, className = "" }: { src?: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState("");
  const classes = `art ${className}`;
  if (src && failed !== src) {
    // User-provided image hosts are not known at build time.
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={classes} alt="" src={src} onError={() => setFailed(src)} />;
  }
  return <span aria-hidden className={`${classes} monogram`}>{name.trim().slice(0, 1).toUpperCase()}</span>;
}

export function picture(kind: Kind, entry: { id: string; hasPicture: boolean }) {
  return entry.hasPicture ? `/api/${kind}s/${entry.id}/picture` : null;
}

const Favorites = createContext<{ saved: Artist[]; toggle: (artist: Artist) => void }>({ saved: [], toggle() {} });
const storageKey = "bitradio:saved";
let inMemory: string | undefined;

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(storageKey, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(storageKey, refresh);
  };
}

function storedArtists() {
  try { return inMemory ?? localStorage.getItem(storageKey) ?? "[]"; }
  catch { return "[]"; }
}

export function SaveArtist({ artist }: { artist: Artist }) {
  const { saved, toggle } = useContext(Favorites);
  const active = saved.some(item => item.id === artist.id);
  const label = active ? `Remove ${artist.name} from saved artists` : `Save ${artist.name}`;
  return (
    <button type="button" className="icon favorite" aria-pressed={active} aria-label={label} title={label}
      onClick={() => toggle(artist)}>
      <Heart fill={active ? "currentColor" : "none"} />
    </button>
  );
}

const sections = [
  { path: "/", text: "Radio", Icon: Radio },
  { path: "/artist", text: "Artists", Icon: MicVocal },
  { path: "/venue", text: "Venues", Icon: MapPin },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const raw = useSyncExternalStore(subscribe, storedArtists, () => "[]");
  const saved = useMemo<Artist[]>(() => {
    try {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list.filter(item => item?.id && typeof item.name === "string") : [];
    } catch { return []; }
  }, [raw]);

  function toggle({ id, name, hasPicture }: Artist) {
    const next = saved.some(item => item.id === id)
      ? saved.filter(item => item.id !== id)
      : [...saved, { id, name, hasPicture }];
    const value = JSON.stringify(next);
    try { localStorage.setItem(storageKey, value); inMemory = undefined; }
    catch { inMemory = value; }
    window.dispatchEvent(new Event(storageKey));
  }

  return (
    <Favorites.Provider value={{ saved, toggle }}>
      <header className="top">
        <div className="frame mast">
          <Link href="/" className="brand"><AudioLines aria-hidden />BITRadio</Link>
          <nav aria-label="Main">
            {sections.map(({ path: href, text, Icon }) => (
              <Link key={href} href={href} aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}>
                <Icon aria-hidden />{text}
              </Link>
            ))}
          </nav>
          <button className="outline" onClick={() => setOpen(true)}><Heart /> Saved{saved.length ? ` (${saved.length})` : ""}</button>
        </div>
      </header>
      {open && (
        <Modal title="Saved artists" close={() => setOpen(false)}>
          {!saved.length && <p>Tap the heart beside an artist to save them on this device.</p>}
          {saved.map(artist => (
            <div className="row" key={artist.id}>
              <Artwork src={picture("artist", artist)} name={artist.name} />
              <Link className="grow" href={`/artist/${artist.id}`} onClick={() => setOpen(false)}>{artist.name}</Link>
              <SaveArtist artist={artist} />
            </div>
          ))}
        </Modal>
      )}
      {children}
    </Favorites.Provider>
  );
}

export function isoDate(days = 0) {
  const now = new Date();
  now.setDate(now.getDate() + days);
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", options);
}

export function showTime(time: string | null) {
  return time ? new Date(`2000-01-01T${time}`).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "Time TBA";
}

export function CalendarTile({ date }: { date: string }) {
  return (
    <time className="date-tile" dateTime={date} title={dateLabel(date, { dateStyle: "full" })}>
      {dateLabel(date, { month: "short" })}<b>{Number(date.slice(-2))}</b>
    </time>
  );
}
