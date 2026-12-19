import { createArtist, listArtists, similarArtists } from "@/lib/catalog";
import { fail, json, readJson } from "@/lib/http";
import { requiredViewer } from "@/lib/viewer";

export async function GET(request: Request) {
  try {
    const similar = new URL(request.url).searchParams.get("similar");
    if (similar) {
      const matches = await similarArtists(similar);
      return json({
        matches: matches.map((artist) => ({
          id: artist.id,
          name: artist.name,
          claimed: Boolean(artist.claimed_by),
        })),
      });
    }
    const artists = await listArtists();
    return json({
      artists: artists.map((artist) => ({
        id: artist.id,
        name: artist.name,
        bio: artist.bio,
        claimed: Boolean(artist.claimed_by),
        hasPicture: Boolean(artist.has_upload || artist.picture_url),
        sampleCount: Number(artist.sample_count),
      })),
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const viewer = await requiredViewer(request);
    if (viewer instanceof Response) return viewer;
    const body = await readJson(request);
    const id = await createArtist({
      name: String(body.name ?? ""),
      bio: String(body.bio ?? ""),
      viewerSub: viewer.sub,
      claim: true,
      confirmDifferent: body.confirmDifferent === true,
    });
    return json({ id }, 201);
  } catch (error) {
    return fail(error);
  }
}
