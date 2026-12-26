import { enterInput } from "@/rules/groups";
import { refuseInput, userRoute } from "@/server/api-route";
import { askToJoin } from "@/server/groups";

export const POST = userRoute(async (request, user, { params }: RouteContext<"/api/groups/[id]/ask">) => {
  const input = enterInput.safeParse(await request.json().catch(() => ({})));
  if (!input.success) return refuseInput(input.error);
  await askToJoin(user.id, (await params).id, input.data);
  return Response.json({});
});
