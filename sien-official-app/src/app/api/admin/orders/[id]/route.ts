import type { Prisma } from "@prisma/client";
import { isAdminRequest } from "@/lib/admin-api-auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { readJson, ApiError, apiErrorResponse } from "@/lib/api-input";
import { validateAdminOrderUpdate, reconcileAdminOrderPrice } from "@/lib/admin-order-input";
import { adjustmentAmount, readRevenueAdjustment, revenueAtDelivery } from "@/lib/order-revenue";
import { completeTrackOrder } from "@/lib/admin-track-delivery";
import { orderQuoteBasis } from "@/lib/order-quote";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest(request))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {

    const { id } = await params;
    const body = await readJson(request);
    const { quoteBasis, previousPrice, intakeNotesVersion, ...fields } = body;
    const savingQuote = quoteBasis !== undefined;
    if (savingQuote && (Object.keys(fields).length !== 1 || fields.price === undefined || previousPrice === undefined)) {
      throw new ApiError(400, "見積もりの入力を確認してください。");
    }
    if (intakeNotesVersion !== undefined && (typeof intakeNotesVersion !== "string" || Object.keys(fields).length !== 1 || fields.intakeNotes === undefined || savingQuote)) {
      throw new ApiError(400, "追加の聴取内容を確認してください。");
    }
    const update = validateAdminOrderUpdate(savingQuote || intakeNotesVersion !== undefined ? fields : body);
    const { status, clientEmail, twitterId, clientName, isRepeater } = update;

    const currentOrder = await prisma.order.findUnique({ where: { id } });
    if (!currentOrder) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }
    if (typeof intakeNotesVersion === "string" && intakeNotesVersion !== currentOrder.updatedAt.toISOString()) {
      if (update.intakeNotes === currentOrder.intakeNotes) return NextResponse.json({ success: true, order: currentOrder });
      throw new ApiError(409, "依頼が更新されています。入力したメモを控え、再読み込みしてから保存してください。");
    }

    if (savingQuote) {
      const receipt = await prisma.submissionReceipt.findUnique({
        where: { entityType_entityId: { entityType: "ORDER", entityId: id } },
        select: { quote: true },
      });
      const basis = orderQuoteBasis(receipt?.quote, currentOrder);
      if (quoteBasis !== (basis?.amount ?? null) || (previousPrice !== currentOrder.price && update.price !== currentOrder.price)) {
        throw new ApiError(409, "見積もりが更新されています。ページを再読み込みしてから、もう一度金額を確認してください。");
      }
      // The quote total can include consultation fees. Keep the original breakdown separate.
      if (update.price === currentOrder.price) return NextResponse.json({ success: true, order: currentOrder });
    } else {
      reconcileAdminOrderPrice(update, currentOrder);
    }
    const dataToUpdate: Prisma.OrderUpdateManyMutationInput = { ...update };
    if (isRepeater === undefined) {
      const emailChanged = clientEmail !== undefined && clientEmail !== currentOrder.clientEmail;
      const twitterChanged = twitterId !== undefined && twitterId !== currentOrder.twitterId;
      const nameChanged = clientName !== undefined && clientName !== currentOrder.clientName;

      // クライアント情報が変更された場合のみ、リピーター判定を再計算
      if (emailChanged || twitterChanged || nameChanged) {
        const newEmail = clientEmail !== undefined ? clientEmail : currentOrder.clientEmail;
        const newTwitterId = twitterId !== undefined ? twitterId : currentOrder.twitterId;
        const newName = clientName !== undefined ? clientName : currentOrder.clientName;

        const { checkIsRepeater } = await import("@/lib/repeater");
        dataToUpdate.isRepeater = await checkIsRepeater(newEmail, newTwitterId, newName, id, currentOrder.createdAt);
      }
    }

    const price = update.price === undefined ? currentOrder.price : update.price;
    if (price !== null && price + adjustmentAmount(readRevenueAdjustment(currentOrder.revenueAdjustment)) > 2147483647) {
      throw new ApiError(400, "追加料金を含む合計金額を確認してください。");
    }
    if (price !== currentOrder.price || (update.options !== undefined && update.options !== currentOrder.options) || (update.serviceType !== undefined && update.serviceType !== currentOrder.serviceType)) {
      dataToUpdate.financeVersion = { increment: 1 };
    }
    const completeGroup = !!currentOrder.trackCount && status === "COMPLETED" && currentOrder.status !== "COMPLETED";
    if (status === "COMPLETED" && currentOrder.status !== "COMPLETED" && !completeGroup) {
      const deliveredAt = currentOrder.deliveredAt ?? new Date();
      if (!currentOrder.deliveredAt) dataToUpdate.deliveredAt = deliveredAt;
      const revenue = revenueAtDelivery({ ...currentOrder, price }, deliveredAt);
      if (revenue) Object.assign(dataToUpdate, revenue, { confirmedAt: currentOrder.confirmedAt ?? new Date(), financeVersion: { increment: 1 } });
    }

    const updatedOrder = await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`order-finance:${id}`}, 0))`;
      if (currentOrder.trackCount && status && status !== "COMPLETED" && status !== "CANCELED" && ["COMPLETED", "CANCELED", "CANCELLED"].includes(currentOrder.status)) {
        const unfinished = await tx.orderTrack.count({ where: { orderId: id, status: { not: "COMPLETED" } } });
        if (!unfinished) throw new ApiError(409, currentOrder.status === "COMPLETED" ? "作業中に戻すには、依頼詳細で該当する曲の進捗を変更してください。" : "全曲が納品済みのため、依頼を納品済みに戻してから曲の進捗を変更してください。");
      }
      if (completeGroup) {
        const now = new Date();
        await tx.orderTrack.updateMany({ where: { orderId: id, OR: [{ status: { not: "COMPLETED" } }, { deliveredAt: null }] }, data: { status: "COMPLETED", deliveredAt: now, version: { increment: 1 } } });
        const result = await tx.orderTrack.aggregate({ where: { orderId: id }, _max: { deliveredAt: true }, _count: true });
        if (result._count !== currentOrder.trackCount || !result._max.deliveredAt) throw new ApiError(409, "楽曲の登録内容を確認してください。");
        Object.assign(dataToUpdate, completeTrackOrder(currentOrder, result._max.deliveredAt, price));
      }
      const updated = await tx.order.updateMany({
        where: { id, updatedAt: currentOrder.updatedAt, financeVersion: currentOrder.financeVersion },
        data: dataToUpdate,
      });
      if (!updated.count) throw new ApiError(409, "別の更新がありました。ページを再読み込みしてから、もう一度保存してください。");
      return tx.order.findUnique({ where: { id } });
    });

    return NextResponse.json({ success: true, order: updatedOrder });
  } catch (error) {
    const response = apiErrorResponse(error);
    if (response) return response;
    console.error("Failed to update order");
    return NextResponse.json({ success: false, error: "Failed to update order" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest(request))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {

    const { id } = await params;

    await prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${`order-finance:${id}`}, 0))`;
      const record = await tx.order.findUnique({ where: { id }, select: { businessContactId: true, confirmedPrice: true, trackCount: true, _count: { select: { payments: true } } } });
      if (record && (record.businessContactId || record.confirmedPrice !== null || record.trackCount || record._count.payments)) throw new ApiError(409, "依頼の履歴を保管するため削除できません。アーカイブをご利用ください。");
      await tx.order.delete({ where: { id } });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    const response = apiErrorResponse(error);
    if (response) return response;
    console.error("Failed to delete order:", error);
    return NextResponse.json({ success: false, error: "Failed to delete order" }, { status: 500 });
  }
}
