import { deleteTransaction, updateTransaction, type TransactionInput } from "@/lib/portfolio";
import { json, jsonError, requireViewer, scopeOf } from "@/lib/viewer";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) return jsonError("紀錄編號不正確");
  try {
    const body = (await request.json()) as TransactionInput;
    await updateTransaction(scopeOf(viewer), id, body);
    return json({ ok: true });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "更新失敗");
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const { id } = await context.params;
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) return jsonError("紀錄編號不正確");
  try {
    await deleteTransaction(scopeOf(viewer), id);
    return json({ ok: true });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "刪除失敗");
  }
}
