import { ArtistDetail } from "@/components/ArtistDetail";

export default async function ArtistDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  return <ArtistDetail id={id} editing={query.edit === "1"} />;
}
