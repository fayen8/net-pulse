import { dismissSampleBanner } from "@/lib/portfolio";
import { json, requireViewer, scopeOf } from "@/lib/viewer";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  await dismissSampleBanner(scopeOf(viewer));
  return json({ ok: true });
}
