import { userRoute } from "@/server/api-route";
import { joinGroup } from "@/server/groups";

export const POST = userRoute(async (_request, user, { params }: RouteContext<"/api/groups/[id]/join">) => {
  await joinGroup(user.id, (await params).id);
  return Response.json({});
});
