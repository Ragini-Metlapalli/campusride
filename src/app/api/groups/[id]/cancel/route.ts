import { cancelInput } from "@/rules/groups";
import { refuseInput, userRoute } from "@/server/api-route";
import { cancelGroup } from "@/server/managing";

/** Cancels the group for everyone in it. */
export const POST = userRoute(async (request, user, { params }: RouteContext<"/api/groups/[id]/cancel">) => {
  const input = cancelInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return refuseInput(input.error);
  await cancelGroup(user.id, (await params).id, input.data.others);
  return Response.json({});
});
