import { userRoute } from "@/server/api-route";

/** Whether the site and its database can answer right now. Open pages ask this before they update themselves. */
export const GET = userRoute(async () => new Response(null, { status: 204 }));
