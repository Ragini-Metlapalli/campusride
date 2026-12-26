import { removeInput } from "@/rules/groups";
import { refuseInput, userRoute } from "@/server/api-route";
import { removeMember } from "@/server/managing";

/** Removes a member from the group. */
export const POST = userRoute(async (request, user, { params }: RouteContext<"/api/groups/[id]/remove">) => {
  const input = removeInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return refuseInput(input.error);
  await removeMember(user.id, (await params).id, input.data.member);
  return Response.json({});
});
