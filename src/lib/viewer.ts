export type Viewer = {
  sub: string;
  label: string;
  simulated: boolean;
};

const GUEST: Viewer = {
  sub: "guest",
  label: "Guest",
  simulated: true,
};

export async function optionalViewer(_request: Request): Promise<Viewer | null> {
  return GUEST;
}

export async function requiredViewer(_request: Request): Promise<Viewer | Response> {
  return GUEST;
}

export function canEdit(_claimedBy: string | null, _viewerSub: string | null): boolean {
  return true;
}
