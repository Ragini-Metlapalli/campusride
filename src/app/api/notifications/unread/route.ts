import { userRoute } from "@/server/api-route";
import { countUnread } from "@/server/notifications";

/** The number at the bell. */
export const GET = userRoute(async (_request, user) => Response.json({ unread: await countUnread(user.id) }));
