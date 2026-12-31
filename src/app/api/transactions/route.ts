import { createTransaction, type TransactionInput } from "@/lib/portfolio";
import { json, jsonError, requireViewer, scopeOf } from "@/lib/viewer";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  try {
    const body = (await request.json()) as TransactionInput;
    const id = await createTransaction(scopeOf(viewer), body, false);
    return json({ id }, 201);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "新增失敗");
  }
}
