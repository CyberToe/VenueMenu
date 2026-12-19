import { ProfilePage } from "@/components/ProfilePage";

export default async function VenueDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  return <ProfilePage key={`${id}:${query.edit}`} kind="venue" id={id} editing={query.edit === "1"} />;
}
