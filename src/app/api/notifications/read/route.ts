import { seenInput } from "@/rules/notifications";
import { refuseInput, userRoute } from "@/server/api-route";
import { markAsRead } from "@/server/notifications";

/** Marks the notifications that the user has seen as read. */
export const POST = userRoute(async (request, user) => {
  const input = seenInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return refuseInput(input.error);
  await markAsRead(user.id, input.data.ids);
  return Response.json({});
});
