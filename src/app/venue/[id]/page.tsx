import { VenueDetail } from "@/components/VenueDetail";

export default async function VenueDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  return <VenueDetail id={id} editing={query.edit === "1"} />;
}
