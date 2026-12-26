import { userRoute } from "@/server/api-route";
import { askToJoin } from "@/server/groups";

export const POST = userRoute(async (_request, user, { params }: RouteContext<"/api/groups/[id]/ask">) => {
  await askToJoin(user.id, (await params).id);
  return Response.json({});
});
