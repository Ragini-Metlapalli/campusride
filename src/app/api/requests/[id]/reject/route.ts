import { userRoute } from "@/server/api-route";
import { rejectRequest } from "@/server/requests";

export const POST = userRoute(async (_request, user, { params }: RouteContext<"/api/requests/[id]/reject">) => {
  await rejectRequest(user.id, (await params).id);
  return Response.json({});
});
