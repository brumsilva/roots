import { connection } from "next/server";
import { handle, json } from "@/server/http";
import { toastLinks } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";
import { toastConfig, toastEmployees } from "@/server/toast";

/** Toast POS links (owner): who on the team is which Toast employee. Read only on Toast's side. */
export const GET = handle(async () => {
  await connection();
  await requireStaff(["owner"]);
  const links = await toastLinks();
  if (!toastConfig()) return json({ connected: false, employees: [], links });
  try {
    return json({ connected: true, employees: await toastEmployees(), links });
  } catch (error) {
    console.error("[toast] employees", error);
    return json({
      connected: true,
      employees: [],
      links,
      error: "Toast didn’t answer. Check the credentials and try again.",
    });
  }
});
