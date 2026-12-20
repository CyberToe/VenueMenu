import { randomUUID } from "node:crypto";
import { directAudioUrl, listenLink, MAX_AUDIO_BYTES, sniffAudio } from "./audio";
import { sql } from "./db";
import { distanceKm, geocodePlace } from "./geo";
import { cleanText, nameKey, namesAreSimilar } from "./names";
import { canEdit } from "./viewer";
import { colorPoster, directImageUrl, MAX_IMAGE_BYTES, sniffImage } from "./poster";
import { toneWav } from "./wav";

export const MAX_SONGS = 5;
export const MAX_VENUE_PHOTOS = 12;

const artistColumns = `id, name, name_key, bio, claimed_by, picture_url, (picture is not null) as has_upload`;
const venueColumns = `id, name, name_key, address, lat, lng, geocode_label, claimed_by, picture_url, (picture is not null) as has_upload`;

export type ArtistRow = {
  id: string;
  name: string;
  name_key: string;
  bio: string;
  claimed_by: string | null;
  picture_url: string | null;
  has_upload: boolean;
};

export type VenueRow = {
  id: string;
  name: string;
  name_key: string;
  address: string;
  lat: number | null;
  lng: number | null;
  geocode_label: string | null;
  claimed_by: string | null;
  picture_url: string | null;
  has_upload: boolean;
};

export class CatalogError extends Error {
  status: number;
  payload: Record<string, unknown>;
  constructor(status: number, message: string, payload: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeed(): Promise<void> {
  seedPromise ??= seedIfEmpty().catch((error: unknown) => {
    seedPromise = null;
    throw error;
  });
  await seedPromise;
}

async function seedIfEmpty(): Promise<void> {
  const existing = await sql<{ count: string }>("select count(*)::text as count from artists");
  if (Number(existing[0]?.count ?? 0) > 0) {
    await addSamplePosters();
    await addSampleVenuePosters();
    return;
  }

  const today = new Date();
  const day = (offset: number) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offset));
    return date.toISOString().slice(0, 10);
  };

  const venues = [
    ["Harbourfront Stage", "235 Queens Quay W, Toronto, ON", 43.6387, -79.3817, "#8a4b2f"],
    ["Danforth Music Hall", "147 Danforth Ave, Toronto, ON", 43.6772, -79.3525, "#4d3b6b"],
    ["Lee's Palace", "529 Bloor St W, Toronto, ON", 43.6654, -79.4114, "#2f5d4a"],
  ] as const;
  const artists = [
    ["Northline", "Sample artist for the Toronto radio list.", 262, "#c4622d"],
    ["Cedar & Wire", "Sample artist with a second local date.", 330, "#3d6b4f"],
    ["Mira Sol", "Sample artist playing the west end.", 392, "#2f4d6b"],
  ] as const;

  const venueIds: string[] = [];
  for (const [name, address, lat, lng, color] of venues) {
    const id = randomUUID();
    venueIds.push(id);
    await sql(
      `insert into venues (id, name, name_key, address, lat, lng, geocode_label, claimed_by, picture, picture_mime)
       values ($1, $2, $3, $4, $5, $6, $7, null, $8, 'image/png')`,
      [id, name, nameKey(name), address, lat, lng, address, colorPoster(color)],
    );
  }

  const artistIds: string[] = [];
  for (const [name, bio, freq, color] of artists) {
    const id = randomUUID();
    artistIds.push(id);
    await sql(
      `insert into artists (id, name, name_key, bio, claimed_by, picture, picture_mime)
       values ($1, $2, $3, $4, null, $5, 'image/png')`,
      [id, name, nameKey(name), bio, colorPoster(color)],
    );
    const wav = toneWav(freq);
    await sql(
      `insert into samples (id, artist_id, title, kind, mime, audio, top_rank)
       values ($1, $2, $3, 'upload', 'audio/wav', $4, 1)`,
      [randomUUID(), id, `${name} sample tone`, wav],
    );
  }

  const shows = [
    [artistIds[0], venueIds[0], day(2), "20:00"],
    [artistIds[1], venueIds[1], day(5), "21:00"],
    [artistIds[2], venueIds[2], day(9), "19:30"],
    [artistIds[0], venueIds[1], day(16), "20:30"],
  ] as const;
  for (const [artistId, venueId, showDate, startTime] of shows) {
    await sql(
      `insert into shows (id, artist_id, venue_id, show_date, start_time) values ($1, $2, $3, $4, $5)`,
      [randomUUID(), artistId, venueId, showDate, startTime],
    );
  }
}

const samplePosterColors: Record<string, string> = {
  Northline: "#c4622d",
  "Cedar & Wire": "#3d6b4f",
  "Mira Sol": "#2f4d6b",
};

async function addSamplePosters() {
  const names = Object.keys(samplePosterColors);
  const rows = await sql<{ id: string; name: string }>(
    `select id, name from artists where picture is null and picture_url is null and name in ($1, $2, $3)`,
    names,
  );
  for (const row of rows) {
    const color = samplePosterColors[row.name];
    if (!color) continue;
    await sql("update artists set picture = $2, picture_mime = 'image/png' where id = $1", [
      row.id,
      colorPoster(color),
    ]);
  }
}

const sampleVenuePosterColors: Record<string, string> = {
  "Harbourfront Stage": "#8a4b2f",
  "Danforth Music Hall": "#4d3b6b",
  "Lee's Palace": "#2f5d4a",
};

async function addSampleVenuePosters() {
  const names = Object.keys(sampleVenuePosterColors);
  const rows = await sql<{ id: string; name: string }>(
    `select id, name from venues where picture is null and picture_url is null and name in ($1, $2, $3)`,
    names,
  );
  for (const row of rows) {
    const color = sampleVenuePosterColors[row.name];
    if (!color) continue;
    await sql("update venues set picture = $2, picture_mime = 'image/png' where id = $1", [
      row.id,
      colorPoster(color),
    ]);
  }
}

export async function listArtists() {
  await ensureSeed();
  return sql<ArtistRow & { sample_count: string }>(
    `select ${artistColumns}, (select count(*)::text from samples s where s.artist_id = a.id) as sample_count
     from artists a order by a.name`,
  );
}

export async function listVenues() {
  await ensureSeed();
  return sql<VenueRow>(`select ${venueColumns} from venues order by name`);
}

export async function similarArtists(name: string) {
  await ensureSeed();
  const rows = await sql<ArtistRow>(`select ${artistColumns} from artists`);
  return rows.filter((row) => namesAreSimilar(row.name, name));
}

export async function similarVenues(name: string, address: string) {
  await ensureSeed();
  const rows = await sql<VenueRow>(`select ${venueColumns} from venues`);
  return rows.filter(
    (row) => namesAreSimilar(row.name, name) || (address && nameKey(row.address) === nameKey(address)),
  );
}

export async function getArtist(id: string) {
  await ensureSeed();
  const artists = await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [id]);
  const artist = artists[0];
  if (!artist) return null;
  const samples = await sql<{ id: string; title: string; kind: string; source_url: string | null; top_rank: number | null }>(
    "select id, title, kind, source_url, top_rank from samples where artist_id = $1 order by top_rank nulls last, created_at",
    [id],
  );
  const links = await sql<{ id: string; platform: string; url: string }>(
    "select id, platform, url from listen_links where artist_id = $1 order by created_at",
    [id],
  );
  const shows = await sql<{
    id: string;
    show_date: string;
    start_time: string | null;
    venue_id: string;
    venue_name: string;
    address: string;
  }>(
    `select s.id, s.show_date::text as show_date, s.start_time, v.id as venue_id, v.name as venue_name, v.address
     from shows s join venues v on v.id = s.venue_id
     where s.artist_id = $1 order by s.show_date, s.start_time`,
    [id],
  );
  return { artist, samples, links, shows };
}

export async function getVenue(id: string) {
  await ensureSeed();
  const venues = await sql<VenueRow>(`select ${venueColumns} from venues where id = $1`, [id]);
  const venue = venues[0];
  if (!venue) return null;
  const shows = await sql<{
    id: string;
    show_date: string;
    start_time: string | null;
    artist_id: string;
    artist_name: string;
    claimed_by: string | null;
  }>(
    `select s.id, s.show_date::text as show_date, s.start_time, a.id as artist_id, a.name as artist_name, a.claimed_by
     from shows s join artists a on a.id = s.artist_id
     where s.venue_id = $1 order by s.show_date, s.start_time`,
    [id],
  );
  const photos = await sql<{ id: string; caption: string }>(
    "select id, caption from venue_photos where venue_id = $1 order by created_at, id",
    [id],
  );
  return { venue, shows, photos };
}

export async function addVenuePhoto(venueId: string, viewerSub: string, bytes: Uint8Array, caption: string) {
  const venue = (await sql<VenueRow>(`select ${venueColumns} from venues where id = $1`, [venueId]))[0];
  if (!venue) throw new CatalogError(404, "Venue not found.");
  assertEditable(venue.claimed_by, viewerSub);
  const count = await sql<{ count: string }>("select count(*)::text as count from venue_photos where venue_id = $1", [venueId]);
  if (Number(count[0]?.count ?? 0) >= MAX_VENUE_PHOTOS) {
    throw new CatalogError(400, `Each venue can have up to ${MAX_VENUE_PHOTOS} photos. Delete one to add another.`);
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) throw new CatalogError(400, "Upload photos up to 2 MB each.");
  const mime = sniffImage(bytes);
  if (!mime) throw new CatalogError(400, "Upload JPEG, PNG, GIF, or WebP photos.");
  const id = randomUUID();
  await sql("insert into venue_photos (id, venue_id, image, mime, caption) values ($1, $2, $3, $4, $5)", [
    id,
    venueId,
    Buffer.from(bytes),
    mime,
    cleanText(caption, 120),
  ]);
  return id;
}

export async function deleteVenuePhoto(venueId: string, photoId: string, viewerSub: string) {
  const venue = (await sql<VenueRow>(`select ${venueColumns} from venues where id = $1`, [venueId]))[0];
  if (!venue) throw new CatalogError(404, "Venue not found.");
  assertEditable(venue.claimed_by, viewerSub);
  const deleted = await sql("delete from venue_photos where id = $1 and venue_id = $2 returning id", [photoId, venueId]);
  if (!deleted.length) throw new CatalogError(404, "Photo not found.");
}

export async function venuePhoto(venueId: string, photoId: string) {
  const rows = await sql<{ mime: string; image: Buffer | Uint8Array }>(
    "select mime, image from venue_photos where id = $1 and venue_id = $2",
    [photoId, venueId],
  );
  return rows[0] ?? null;
}

function assertEditable(claimedBy: string | null, viewerSub: string) {
  if (!canEdit(claimedBy, viewerSub)) {
    throw new CatalogError(403, "This page is claimed. Only the person who claimed it can edit it.");
  }
}

export async function createArtist(input: {
  name: string;
  bio: string;
  viewerSub: string;
  claim: boolean;
  confirmDifferent: boolean;
}) {
  const name = cleanText(input.name, 80);
  if (name.length < 2) throw new CatalogError(400, "Enter an artist name.");
  const matches = await similarArtists(name);
  if (matches.length > 0 && !input.confirmDifferent) {
    throw new CatalogError(409, "An unclaimed artist with a similar name already exists.", {
      matches: matches.map(publicArtist),
      blocked: false,
    });
  }
  const id = randomUUID();
  await sql(
    `insert into artists (id, name, name_key, bio, claimed_by, created_by)
     values ($1, $2, $3, $4, $5, $6)`,
    [id, name, nameKey(name), cleanText(input.bio, 600), input.claim ? input.viewerSub : null, input.viewerSub],
  );
  return id;
}

export async function createVenue(input: {
  name: string;
  address: string;
  viewerSub: string;
  claim: boolean;
  confirmDifferent: boolean;
}) {
  const name = cleanText(input.name, 80);
  const address = cleanText(input.address, 180);
  if (name.length < 2) throw new CatalogError(400, "Enter a venue name.");
  if (address.length < 5) throw new CatalogError(400, "Enter a venue address.");
  const matches = await similarVenues(name, address);
  if (matches.length > 0 && !input.confirmDifferent) {
    throw new CatalogError(409, "An unclaimed venue with a similar name or address already exists.", {
      matches: matches.map(publicVenue),
      blocked: false,
    });
  }
  const geo = await geocodePlace(address);
  const id = randomUUID();
  await sql(
    `insert into venues (id, name, name_key, address, lat, lng, geocode_label, claimed_by, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      name,
      nameKey(name),
      address,
      geo?.lat ?? null,
      geo?.lng ?? null,
      geo?.label ?? null,
      input.claim ? input.viewerSub : null,
      input.viewerSub,
    ],
  );
  return { id, geocoded: Boolean(geo), label: geo?.label ?? null };
}

export async function updateArtist(id: string, viewerSub: string, name: string, bio: string) {
  const current = await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [id]);
  if (!current[0]) throw new CatalogError(404, "Artist not found.");
  assertEditable(current[0].claimed_by, viewerSub);
  const nextName = cleanText(name, 80);
  if (nextName.length < 2) throw new CatalogError(400, "Enter an artist name.");
  await sql("update artists set name = $2, name_key = $3, bio = $4, updated_at = now() where id = $1", [
    id,
    nextName,
    nameKey(nextName),
    cleanText(bio, 600),
  ]);
}

export async function updateVenue(id: string, viewerSub: string, name: string, address: string) {
  const current = await sql<VenueRow>(`select ${venueColumns} from venues where id = $1`, [id]);
  if (!current[0]) throw new CatalogError(404, "Venue not found.");
  assertEditable(current[0].claimed_by, viewerSub);
  const nextName = cleanText(name, 80);
  const nextAddress = cleanText(address, 180);
  if (nextName.length < 2 || nextAddress.length < 5) {
    throw new CatalogError(400, "Enter a venue name and address.");
  }
  const geo = await geocodePlace(nextAddress);
  await sql(
    `update venues set name = $2, name_key = $3, address = $4, lat = $5, lng = $6, geocode_label = $7, updated_at = now()
     where id = $1`,
    [id, nextName, nameKey(nextName), nextAddress, geo?.lat ?? null, geo?.lng ?? null, geo?.label ?? null],
  );
}

export async function claimArtist(id: string, viewerSub: string) {
  const rows = await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [id]);
  if (!rows[0]) throw new CatalogError(404, "Artist not found.");
  await sql("update artists set claimed_by = $2, updated_at = now() where id = $1", [id, viewerSub]);
}

export async function claimVenue(id: string, viewerSub: string) {
  const rows = await sql<VenueRow>(`select ${venueColumns} from venues where id = $1`, [id]);
  if (!rows[0]) throw new CatalogError(404, "Venue not found.");
  await sql("update venues set claimed_by = $2, updated_at = now() where id = $1", [id, viewerSub]);
}

export async function addShow(input: {
  viewerSub: string;
  artistId?: string;
  venueId?: string;
  showDate: string;
  startTime: string;
  from: "artist" | "venue";
  newVenueName?: string;
  newVenueAddress?: string;
  newArtistName?: string;
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.showDate)) throw new CatalogError(400, "Enter a show date.");
  const startTime = cleanText(input.startTime, 8);
  let artistId = input.artistId ?? "";
  let venueId = input.venueId ?? "";

  if (input.from === "artist") {
    const artist = (await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [artistId]))[0];
    if (!artist) throw new CatalogError(404, "Artist not found.");
    assertEditable(artist.claimed_by, input.viewerSub);
    if (!venueId) {
      const created = await createVenue({
        name: input.newVenueName ?? "",
        address: input.newVenueAddress ?? "",
        viewerSub: input.viewerSub,
        claim: false,
        confirmDifferent: false,
      });
      venueId = created.id;
    }
  } else {
    const venue = (await sql<VenueRow>(`select ${venueColumns} from venues where id = $1`, [venueId]))[0];
    if (!venue) throw new CatalogError(404, "Venue not found.");
    assertEditable(venue.claimed_by, input.viewerSub);
    if (!artistId) {
      const name = cleanText(input.newArtistName ?? "", 80);
      const matches = await similarArtists(name);
      const claimed = matches.find((row) => row.claimed_by);
      if (claimed) {
        artistId = claimed.id;
      } else if (matches[0]) {
        artistId = matches[0].id;
      } else {
        artistId = await createArtist({
          name,
          bio: "",
          viewerSub: input.viewerSub,
          claim: false,
          confirmDifferent: true,
        });
      }
    }
  }

  const venue = (await sql<VenueRow>("select id from venues where id = $1", [venueId]))[0];
  const artist = (await sql<ArtistRow>("select id from artists where id = $1", [artistId]))[0];
  if (!venue || !artist) throw new CatalogError(400, "Choose an artist and a venue.");

  const id = randomUUID();
  await sql(
    `insert into shows (id, artist_id, venue_id, show_date, start_time, created_by)
     values ($1, $2, $3, $4, $5, $6)`,
    [id, artistId, venueId, input.showDate, startTime || null, input.viewerSub],
  );
  return id;
}

export async function addSample(input: {
  artistId: string;
  viewerSub: string;
  title: string;
  license: boolean;
  file?: { bytes: Uint8Array; name: string };
  sourceUrl?: string;
}) {
  const artist = (await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [input.artistId]))[0];
  if (!artist) throw new CatalogError(404, "Artist not found.");
  assertEditable(artist.claimed_by, input.viewerSub);
  if (!input.license) {
    throw new CatalogError(400, "Confirm you have the right to let BITRadio stream this recording.");
  }
  const existing = await sql<{ top_rank: number | null }>("select top_rank from samples where artist_id = $1", [input.artistId]);
  if (existing.length >= MAX_SONGS) {
    throw new CatalogError(400, `Each artist can have up to ${MAX_SONGS} songs. Delete one to add another.`);
  }
  const taken = new Set(existing.map((row) => row.top_rank));
  const topRank = [1, 2].find((rank) => !taken.has(rank)) ?? null;
  const title = cleanText(input.title, 80) || "Sample";
  const id = randomUUID();
  if (input.file) {
    if (input.file.bytes.byteLength === 0 || input.file.bytes.byteLength > MAX_AUDIO_BYTES) {
      throw new CatalogError(400, "Upload an audio file up to 4 MB.");
    }
    const mime = sniffAudio(input.file.bytes);
    if (!mime) throw new CatalogError(400, "Upload an MP3, WAV, OGG, M4A, AAC, or FLAC file.");
    await sql(
      `insert into samples (id, artist_id, title, kind, mime, audio, top_rank) values ($1, $2, $3, 'upload', $4, $5, $6)`,
      [id, input.artistId, title, mime, Buffer.from(input.file.bytes), topRank],
    );
    return id;
  }
  const url = directAudioUrl(input.sourceUrl ?? "");
  if (!url) {
    throw new CatalogError(400, "Use a direct https audio file link, such as a link ending in .mp3.");
  }
  await sql(
    `insert into samples (id, artist_id, title, kind, source_url, top_rank) values ($1, $2, $3, 'url', $4, $5)`,
    [id, input.artistId, title, url, topRank],
  );
  return id;
}

export async function setTopSongs(artistId: string, viewerSub: string, picks: string[]) {
  const artist = (await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [artistId]))[0];
  if (!artist) throw new CatalogError(404, "Artist not found.");
  assertEditable(artist.claimed_by, viewerSub);
  const [first = "", second = ""] = picks.filter(Boolean);
  if (first && first === second) throw new CatalogError(400, "Choose two different songs.");
  const owned = new Set(
    (await sql<{ id: string }>("select id from samples where artist_id = $1", [artistId])).map((row) => row.id),
  );
  if ((first && !owned.has(first)) || (second && !owned.has(second))) {
    throw new CatalogError(400, "Choose songs from this artist.");
  }
  await sql(
    `update samples set top_rank = case when id = $2 then 1 when id = $3 then 2 else null end where artist_id = $1`,
    [artistId, first, second],
  );
}

export async function addListenLink(artistId: string, viewerSub: string, platform: string, url: string) {
  const artist = (await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [artistId]))[0];
  if (!artist) throw new CatalogError(404, "Artist not found.");
  assertEditable(artist.claimed_by, viewerSub);
  const link = listenLink(platform, url);
  if (!link) throw new CatalogError(400, "Enter a matching https link for that platform.");
  await sql("insert into listen_links (id, artist_id, platform, url) values ($1, $2, $3, $4)", [
    randomUUID(),
    artistId,
    link.platform,
    link.url,
  ]);
}

export async function deleteShow(from: "artist" | "venue", ownerId: string, showId: string, viewerSub: string) {
  const owner = (await sql<{ claimed_by: string | null }>(`select claimed_by from ${from}s where id = $1`, [ownerId]))[0];
  if (!owner) throw new CatalogError(404, from === "artist" ? "Artist not found." : "Venue not found.");
  assertEditable(owner.claimed_by, viewerSub);
  const deleted = await sql(`delete from shows where id = $1 and ${from}_id = $2 returning id`, [showId, ownerId]);
  if (!deleted.length) throw new CatalogError(404, "Show not found.");
}

export async function deleteArtistMedia(table: "samples" | "listen_links", artistId: string, itemId: string, viewerSub: string) {
  const artist = (await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [artistId]))[0];
  if (!artist) throw new CatalogError(404, "Artist not found.");
  assertEditable(artist.claimed_by, viewerSub);
  const deleted = await sql(`delete from ${table} where id = $1 and artist_id = $2 returning id`, [itemId, artistId]);
  if (!deleted.length) throw new CatalogError(404, table === "samples" ? "Sample not found." : "Listen link not found.");
}

export async function setArtistPicture(input: {
  artistId: string;
  viewerSub: string;
  file?: { bytes: Uint8Array };
  sourceUrl?: string;
}) {
  const artist = (await sql<ArtistRow>(`select ${artistColumns} from artists where id = $1`, [input.artistId]))[0];
  if (!artist) throw new CatalogError(404, "Artist not found.");
  assertEditable(artist.claimed_by, input.viewerSub);
  if (input.file) {
    if (input.file.bytes.byteLength === 0 || input.file.bytes.byteLength > MAX_IMAGE_BYTES) {
      throw new CatalogError(400, "Upload a picture up to 2 MB.");
    }
    const mime = sniffImage(input.file.bytes);
    if (!mime) throw new CatalogError(400, "Upload a JPEG, PNG, GIF, or WebP picture.");
    await sql(
      "update artists set picture = $2, picture_mime = $3, picture_url = null, updated_at = now() where id = $1",
      [input.artistId, Buffer.from(input.file.bytes), mime],
    );
    return;
  }
  const url = directImageUrl(input.sourceUrl ?? "");
  if (!url) throw new CatalogError(400, "Use a direct https picture link ending in .jpg, .png, .gif, or .webp.");
  await sql(
    "update artists set picture = null, picture_mime = null, picture_url = $2, updated_at = now() where id = $1",
    [input.artistId, url],
  );
}

export async function setVenuePicture(input: {
  venueId: string;
  viewerSub: string;
  file?: { bytes: Uint8Array };
  sourceUrl?: string;
}) {
  const venue = (await sql<VenueRow>(`select ${venueColumns} from venues where id = $1`, [input.venueId]))[0];
  if (!venue) throw new CatalogError(404, "Venue not found.");
  assertEditable(venue.claimed_by, input.viewerSub);
  if (input.file) {
    if (input.file.bytes.byteLength === 0 || input.file.bytes.byteLength > MAX_IMAGE_BYTES) {
      throw new CatalogError(400, "Upload a picture up to 2 MB.");
    }
    const mime = sniffImage(input.file.bytes);
    if (!mime) throw new CatalogError(400, "Upload a JPEG, PNG, GIF, or WebP picture.");
    await sql(
      "update venues set picture = $2, picture_mime = $3, picture_url = null, updated_at = now() where id = $1",
      [input.venueId, Buffer.from(input.file.bytes), mime],
    );
    return;
  }
  const url = directImageUrl(input.sourceUrl ?? "");
  if (!url) throw new CatalogError(400, "Use a direct https picture link ending in .jpg, .png, .gif, or .webp.");
  await sql(
    "update venues set picture = null, picture_mime = null, picture_url = $2, updated_at = now() where id = $1",
    [input.venueId, url],
  );
}

export async function venuePicture(id: string) {
  await ensureSeed();
  const rows = await sql<{ picture_mime: string | null; picture: Buffer | Uint8Array | null; picture_url: string | null }>(
    "select picture_mime, picture, picture_url from venues where id = $1",
    [id],
  );
  return rows[0] ?? null;
}

export async function artistPicture(id: string) {
  await ensureSeed();
  const rows = await sql<{ picture_mime: string | null; picture: Buffer | Uint8Array | null; picture_url: string | null }>(
    "select picture_mime, picture, picture_url from artists where id = $1",
    [id],
  );
  return rows[0] ?? null;
}

export async function sampleAudio(id: string) {
  await ensureSeed();
  const rows = await sql<{ kind: string; mime: string | null; audio: Buffer | Uint8Array | null; source_url: string | null }>(
    "select kind, mime, audio, source_url from samples where id = $1",
    [id],
  );
  return rows[0] ?? null;
}

export async function radioShows(input: {
  lat: number;
  lng: number;
  radiusKm: number;
  from: string;
  to: string;
}) {
  await ensureSeed();
  const rows = await sql<{
    show_id: string;
    show_date: string;
    start_time: string | null;
    artist_id: string;
    artist_name: string;
    picture_url: string | null;
    has_upload: boolean;
    venue_id: string;
    venue_name: string;
    venue_picture_url: string | null;
    venue_has_upload: boolean;
    address: string;
    lat: number | null;
    lng: number | null;
    songs: { id: string; title: string; url: string | null }[];
  }>(
    `select s.id as show_id, s.show_date::text as show_date, s.start_time,
            a.id as artist_id, a.name as artist_name,
            a.picture_url, (a.picture is not null) as has_upload,
            v.id as venue_id, v.name as venue_name, v.address, v.lat, v.lng,
            v.picture_url as venue_picture_url, (v.picture is not null) as venue_has_upload,
            sm.songs
     from shows s
     join artists a on a.id = s.artist_id
     join venues v on v.id = s.venue_id
     left join lateral (
       select coalesce(json_agg(json_build_object('id', t.id, 'title', t.title, 'url', t.source_url)
                                order by t.top_rank nulls last, t.created_at), '[]'::json) as songs
       from (
         select id, title, source_url, top_rank, created_at from samples
         where artist_id = a.id
           and (top_rank is not null or not exists (select 1 from samples x where x.artist_id = a.id and x.top_rank is not null))
         order by top_rank nulls last, created_at
         limit 2
       ) t
     ) sm on true
     where s.show_date >= $1 and s.show_date <= $2
     order by s.show_date, a.name`,
    [input.from, input.to],
  );

  return rows
    .filter((row) => row.lat !== null && row.lng !== null)
    .map((row) => ({
      ...row,
      distanceKm: distanceKm(input.lat, input.lng, row.lat as number, row.lng as number),
    }))
    .filter((row) => row.distanceKm <= input.radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.show_date.localeCompare(b.show_date));
}

function publicArtist(row: ArtistRow) {
  return { id: row.id, name: row.name, claimed: Boolean(row.claimed_by) };
}

function publicVenue(row: VenueRow) {
  return { id: row.id, name: row.name, address: row.address, claimed: Boolean(row.claimed_by) };
}
