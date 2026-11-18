import { cache } from "react";
import { redirect } from "next/navigation";
import { currentUser } from "./auth";

export const requirePageUser = cache(async () => {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
});
