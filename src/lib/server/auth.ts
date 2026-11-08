import "server-only";
import { getSessionForApi } from "../auth/session";
import { HttpError } from "./http";

/** The signed-in user for an API request, or a 401. */
export async function requireApiUser() {
  const s = await getSessionForApi();
  if (!s) throw new HttpError(401, "Please sign in to continue.");
  return s;
}
