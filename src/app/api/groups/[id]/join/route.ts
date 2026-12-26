import { enterInput } from "@/rules/groups";
import { refuseInput, userRoute } from "@/server/api-route";
import { joinGroup } from "@/server/groups";

export const POST = userRoute(async (request, user, { params }: RouteContext<"/api/groups/[id]/join">) => {
  const input = enterInput.safeParse(await request.json().catch(() => ({})));
  if (!input.success) return refuseInput(input.error);
  await joinGroup(user.id, (await params).id, input.data);
  return Response.json({});
});
