import { getQuotes, parseSymbols } from "@/lib/quotes";
import { json, jsonError, requireViewer } from "@/lib/viewer";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const url = new URL(request.url);
  const symbols = parseSymbols(url.searchParams.get("symbols"));
  if (symbols.length === 0 && !url.searchParams.get("symbols")) {
    return json(await getQuotes(["TWD=X"], url.searchParams.get("refresh") === "1"));
  }
  if (url.searchParams.get("symbols") && symbols.length === 0) {
    return jsonError("股票代號格式不正確");
  }
  const payload = await getQuotes(symbols, url.searchParams.get("refresh") === "1");
  return json(payload);
}
