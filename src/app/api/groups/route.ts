import { groupInput } from "@/rules/groups";
import { refuseInput, userRoute } from "@/server/api-route";
import { createGroup } from "@/server/groups";

/** Creates a group. The answer has its ID. */
export const POST = userRoute(async (request, user) => {
  const input = groupInput(new Date()).safeParse(await request.json().catch(() => null));
  if (!input.success) return refuseInput(input.error);
  return Response.json({ id: await createGroup(user.id, input.data) }, { status: 201 });
});
