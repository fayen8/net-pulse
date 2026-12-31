import { getPortfolio } from "@/lib/portfolio";
import { json, requireViewer, scopeOf } from "@/lib/viewer";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const portfolio = await getPortfolio(scopeOf(viewer));
  return json(portfolio);
}
