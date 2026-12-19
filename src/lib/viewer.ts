import { getIdentity, requireIdentity } from "../../cursor/identity";

export type Viewer = {
  sub: string;
  label: string;
  simulated: boolean;
};

export async function optionalViewer(request: Request): Promise<Viewer | null> {
  const identity = await getIdentity(request);
  if (!identity.verified) return null;
  return {
    sub: identity.sub,
    label: identity.kind === "key" ? identity.name || "API key" : identity.name || "Signed-in viewer",
    simulated: identity.simulated,
  };
}

export async function requiredViewer(request: Request): Promise<Viewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return {
    sub: identity.sub,
    label: identity.kind === "key" ? identity.name || "API key" : identity.name || "Signed-in viewer",
    simulated: identity.simulated,
  };
}

export function canEdit(claimedBy: string | null, viewerSub: string | null): boolean {
  if (!viewerSub) return false;
  return claimedBy === null || claimedBy === viewerSub;
}
