import type { Route } from "next";
import { redirect } from "next/navigation";

/** Spec §5.2 /account: the same choices live under You in the app (details, password, data). */
export default function AccountPage() {
  redirect("/app/you" as Route);
}
