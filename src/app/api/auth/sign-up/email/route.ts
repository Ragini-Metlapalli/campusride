import { toNextJsHandler } from "better-auth/next-js";
import { serverProblem } from "@/messages";
import { signUpInput } from "@/rules/sign-up";
import { apiRoute } from "@/server/api-route";
import { auth } from "@/server/auth";

const createAccount = toNextJsHandler(auth).POST;

export const POST = apiRoute(async (request) => {
  // The page checks the form as well, but a request can be sent without the page.
  const input = signUpInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return refuse(400, input.error.issues[0]!.message);

  // Only what was checked goes on, so nobody can send a role or a phone number along.
  const headers = new Headers(request.headers);
  headers.delete("content-length");
  const response = await createAccount(
    new Request(request.url, { method: "POST", headers, body: JSON.stringify(input.data) }),
  );
  if (response.status !== 422) return response;

  const { code } = await response.json();
  return code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
    ? refuse(409, "There’s already an account with this email. Please sign in instead.")
    : refuse(500, serverProblem);
});

function refuse(status: number, message: string) {
  return Response.json({ message }, { status });
}
