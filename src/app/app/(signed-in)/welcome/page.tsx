import type { Metadata } from "next";
import { CardReady } from "@/components/customer/card-ready";

export const metadata: Metadata = { title: "You’re in" };

export default function WelcomePage() {
  return <CardReady />;
}
