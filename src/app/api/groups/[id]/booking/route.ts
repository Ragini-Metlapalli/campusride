import { bookingInput } from "@/rules/groups";
import { refuseInput, userRoute } from "@/server/api-route";
import { setBooking } from "@/server/managing";

/** Says how far the booking is. */
export const POST = userRoute(async (request, user, { params }: RouteContext<"/api/groups/[id]/booking">) => {
  const input = bookingInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return refuseInput(input.error);
  await setBooking(user.id, (await params).id, input.data.booking);
  return Response.json({});
});
