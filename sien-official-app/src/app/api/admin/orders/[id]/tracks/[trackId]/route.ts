import { isAdminRequest } from "@/lib/admin-api-auth";
import { ApiError, apiErrorResponse, readJson, textField } from "@/lib/api-input";
import { updateOrderFromTracks } from "@/lib/admin-track-delivery";
import { financeVersion } from "@/lib/order-finance-input";
import { TRACK_STATUS_LABELS } from "@/lib/order-tracks";
import { urlField } from "@/lib/order-validation";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; trackId: string }> }) {
  if (!(await isAdminRequest(request))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id, trackId } = await params;
    const body = await readJson(request, 24000);
    const { status } = body;
    const notesOnly = body.intakeNotes !== undefined;
    if (notesOnly) {
      if (Object.keys(body).some(key => key !== "intakeNotes" && key !== "version") || typeof body.intakeNotes !== "string" || body.intakeNotes.includes("\0")) {
        throw new ApiError(400, "追加の聴取内容を確認してください。");
      }
    } else if (typeof status !== "string" || !Object.hasOwn(TRACK_STATUS_LABELS, status)) {
      throw new ApiError(400, "楽曲の進捗を選び直してください。");
    }
    const intakeNotes = notesOnly ? textField(body, "intakeNotes", false, 5000) : undefined;
    const version = financeVersion(body.version);
    const requestedUrl = body.deliveryUrl === undefined ? undefined : urlField(body, "deliveryUrl") || null;
    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`order-finance:${id}`}, 0))`;
      const order = await tx.order.findUnique({ where: { id }, include: { tracks: true } });
      const track = order?.tracks.find(track => track.id === trackId);
      if (!order || !track) throw new ApiError(404, "楽曲が見つかりません。");
      if (track.version !== version) throw new ApiError(409, "楽曲が更新されています。再読み込みしてください。");
      if (intakeNotes !== undefined) {
        const details = track.details && typeof track.details === "object" && !Array.isArray(track.details) ? track.details : {};
        if ((details.intakeNotes ?? "") !== intakeNotes) {
          await tx.orderTrack.update({ where: { id: trackId }, data: { details: { ...details, intakeNotes }, version: { increment: 1 } } });
        }
        return;
      }
      if (["CANCELED", "CANCELLED"].includes(order.status)) throw new ApiError(409, "依頼のキャンセルを解除してから楽曲の進捗を更新してください。");
      if (typeof status !== "string") return;
      const deliveryUrl = requestedUrl === undefined ? track.deliveryUrl : requestedUrl;
      if (track.status === status && track.deliveryUrl === deliveryUrl) return;
      const deliveredAt = status === "COMPLETED" ? track.deliveredAt ?? new Date() : null;
      const saved = await tx.orderTrack.update({ where: { id: trackId }, data: { status, deliveryUrl, deliveredAt, version: { increment: 1 } } });
      await tx.order.update({ where: { id }, data: updateOrderFromTracks(order, order.tracks.map(item => item.id === trackId ? saved : item)) });
    });
    return Response.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error) ?? Response.json({ success: false, error: "楽曲の変更を保存できませんでした。" }, { status: 500 });
  }
}
