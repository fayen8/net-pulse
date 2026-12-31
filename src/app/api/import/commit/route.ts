import { importRows } from "@/lib/portfolio";
import type { ImportRow } from "@/lib/types";
import { json, jsonError, requireViewer, scopeOf } from "@/lib/viewer";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = (await request.json()) as { rows?: ImportRow[]; clearSampleFirst?: boolean };
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 2000) : [];
    if (rows.length === 0) return jsonError("沒有可匯入的資料");
    const imported = await importRows(scopeOf(viewer), rows, {
      clearSampleFirst: Boolean(body.clearSampleFirst),
    });
    return json({ imported });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "匯入失敗");
  }
}
