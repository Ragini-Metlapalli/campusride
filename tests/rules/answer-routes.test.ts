import { expect, test } from "vitest";
import { POST as withdrawRoute } from "@/app/api/groups/[id]/withdraw/route";
import { POST as approveRoute } from "@/app/api/requests/[id]/approve/route";
import { POST as rejectRoute } from "@/app/api/requests/[id]/reject/route";
import { approve, ask, createForApproval, noLongerActive, startEachTestInTheMorning, withdraw } from "./actions";
import { request, signedIn } from "./requests";

startEachTestInTheMorning();

test("through the API: whoever answers or cancels too late gets the reason, and not an OK", async () => {
  const id = await createForApproval("Priya");
  const [organiser, meera] = [await signedIn("Priya"), await signedIn("Meera")];
  const rohans = await ask("Rohan", id);
  await withdraw("Rohan", id);
  await approve("Priya", await ask("Meera", id));

  for (const [route, about, headers, message] of [
    [approveRoute, rohans, organiser, noLongerActive.message],
    [rejectRoute, rohans, organiser, noLongerActive.message],
    [withdrawRoute, id, meera, "Too late to cancel. The organiser has already accepted you."],
  ] as const) {
    const response = await route(request("/api", { method: "POST", headers }), { params: Promise.resolve({ id: about }) });
    expect([response.status, await response.json()]).toEqual([409, { message }]);
  }
});
