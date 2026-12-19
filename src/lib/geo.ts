export type GeoHit = {
  lat: number;
  lng: number;
  label: string;
  approximate: boolean;
};

const GEO_HOST = "https://geolocator.api.geo.ca/";
const NOMINATIM_HOST = "https://nominatim.openstreetmap.org/search";

export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function looksLikeCanadianPostal(query: string): boolean {
  return /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z](?:[ ]?\d[ABCEGHJ-NPRSTV-Z]\d)?$/i.test(query.trim());
}

export async function geocodePlace(query: string): Promise<GeoHit | null> {
  const q = query.trim().slice(0, 180);
  if (!q) return null;

  const canadian = await geocodeCanada(q);
  if (canadian) return canadian;
  return geocodeNominatim(q);
}

async function geocodeCanada(query: string): Promise<GeoHit | null> {
  const url = new URL(GEO_HOST);
  url.searchParams.set("q", query);
  url.searchParams.set("lang", "en");
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as Array<{
    lat?: number;
    lng?: number;
    name?: string;
    province?: string;
    key?: string;
  }>;
  const hit = rows.find((row) => Number.isFinite(row.lat) && Number.isFinite(row.lng));
  if (!hit || hit.lat === undefined || hit.lng === undefined) return null;
  const postal = looksLikeCanadianPostal(query);
  const label = [hit.name, hit.province].filter(Boolean).join(", ");
  return {
    lat: hit.lat,
    lng: hit.lng,
    label: postal ? `${label || query} (postal area, approximate)` : label || query,
    approximate: postal || hit.key === "fsa",
  };
}

async function geocodeNominatim(query: string): Promise<GeoHit | null> {
  const url = new URL(NOMINATIM_HOST);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  const response = await fetch(url, {
    headers: {
      accept: "application/json",
      "user-agent": "BITRadio/1.0 (concert radio; contact via site owner)",
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
  const hit = rows[0];
  if (!hit?.lat || !hit.lon) return null;
  const lat = Number(hit.lat);
  const lng = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng, label: hit.display_name || query, approximate: false };
}
