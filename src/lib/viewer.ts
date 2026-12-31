import { requireIdentity } from "../../cursor/identity.js";
import type { DataScope } from "./types";

export type Viewer = {
  verified: true;
  sub: string;
  stage: "production" | "preview";
  kind: "person" | "key";
  name: string;
  email: string;
};

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return identity as Viewer;
}

export function scopeOf(viewer: Viewer): DataScope {
  return viewer.stage === "preview" ? "preview" : "production";
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function jsonError(message: string, status = 400): Response {
  return json({ error: message }, status);
}
