import { userRoute } from "@/server/api-route";
import { withdrawRequest } from "@/server/requests";

/** Takes back the request that the student has waiting in this group. */
export const POST = userRoute(async (_request, user, { params }: RouteContext<"/api/groups/[id]/withdraw">) => {
  await withdrawRequest(user.id, (await params).id);
  return Response.json({});
});
