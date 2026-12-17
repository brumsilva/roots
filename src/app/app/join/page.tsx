import type { Metadata } from "next";
import { JoinFlow } from "@/components/onboarding/join-flow";

export const metadata: Metadata = { title: "Get your club card" };

export default function JoinPage() {
  return <JoinFlow />;
}
