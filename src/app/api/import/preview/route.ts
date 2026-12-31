import { parseCsvText } from "@/lib/csv";
import { fetchGoogleSheetCsv } from "@/lib/sheets";
import { json, jsonError, requireViewer } from "@/lib/viewer";

const MAX_CSV_CHARS = 1_500_000;

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    let csv = "";
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { url?: string; csv?: string };
      if (body.url) csv = await fetchGoogleSheetCsv(body.url);
      else if (typeof body.csv === "string") csv = body.csv;
      else return jsonError("請提供試算表網址或 CSV 內容");
    } else {
      csv = await request.text();
    }
    if (!csv.trim()) return jsonError("沒有可解析的資料");
    if (csv.length > MAX_CSV_CHARS) return jsonError("檔案過大");
    return json(parseCsvText(csv));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "預覽失敗");
  }
}
