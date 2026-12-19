import { optionalViewer } from "@/lib/viewer";
import { json } from "@/lib/http";

export async function GET(request: Request) {
  const viewer = await optionalViewer(request);
  return json({ viewer });
}
