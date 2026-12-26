import { userRoute } from "@/server/api-route";
import { approveRequest } from "@/server/requests";

export const POST = userRoute(async (_request, user, { params }: RouteContext<"/api/requests/[id]/approve">) => {
  await approveRequest(user.id, (await params).id);
  return Response.json({});
});
