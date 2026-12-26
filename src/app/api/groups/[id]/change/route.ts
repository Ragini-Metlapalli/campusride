import { changeInput } from "@/rules/groups";
import { refuseInput, userRoute } from "@/server/api-route";
import { changeGroup } from "@/server/managing";

/** Changes the trip, the seats, or the fare. Only what has changed is sent. */
export const POST = userRoute(async (request, user, { params }: RouteContext<"/api/groups/[id]/change">) => {
  const input = changeInput(new Date()).safeParse(await request.json().catch(() => null));
  if (!input.success) return refuseInput(input.error);
  await changeGroup(user.id, (await params).id, input.data);
  return Response.json({});
});
