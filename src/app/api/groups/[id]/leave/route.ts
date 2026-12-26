import { leaveInput } from "@/rules/groups";
import { refuseInput, userRoute } from "@/server/api-route";
import { leaveGroup } from "@/server/leaving";

export const POST = userRoute(async (request, user, { params }: RouteContext<"/api/groups/[id]/leave">) => {
  const input = leaveInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return refuseInput(input.error);
  await leaveGroup(user.id, (await params).id, input.data.seen);
  return Response.json({});
});
