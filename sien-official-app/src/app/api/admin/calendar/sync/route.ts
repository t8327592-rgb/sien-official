import { isAdminRequest } from "@/lib/admin-api-auth";
import { prisma } from "@/lib/prisma";
import { google } from "googleapis";
import { readJson, textField, apiErrorResponse, ApiError } from "@/lib/api-input";
import { deadlineEvent, removeDeadlineEvent, upsertDeadlineEvent } from "@/lib/calendar-event";
export async function POST(request: Request) {
 if (!(await isAdminRequest(request))) return Response.json({ error: "Unauthorized" }, { status: 401 });
 try {
  const body = await readJson(request);
  const orderId = textField(body, "orderId", true, 100);
  const deadline = body.deadline === null ? null : textField(body, "deadline", true, 10);
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new ApiError(404, "依頼が見つかりません。");
  const event = deadline === null ? null : deadlineEvent(order, deadline);
  if (order.formalDeadline !== deadline) throw new ApiError(409, "正式納期が更新されています。最新の値で同期してください。");
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const calendarId = process.env.GOOGLE_CALENDAR_ID;
  if (!clientEmail || !privateKey || !calendarId) return Response.json({ success: true, synced: false, message: "カレンダー連携が未設定のため、同期は実施していません。" });
  const auth = new google.auth.JWT({ email: clientEmail, key: privateKey, scopes: ["https://www.googleapis.com/auth/calendar.events"] });
  const calendar = google.calendar({ version: "v3", auth });
  if (event) await upsertDeadlineEvent(calendar, calendarId, event);
  else await removeDeadlineEvent(calendar, calendarId, orderId);
  return Response.json({ success: true, synced: true });
 } catch (error) {
  const response = apiErrorResponse(error); if (response) return response;
  console.error("Calendar synchronization failed");
  return Response.json({ success: false, error: "カレンダー同期に失敗しました。時間をおいて再試行してください。" }, { status: 503 });
 }
}
