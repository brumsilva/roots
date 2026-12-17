import type { Metadata } from "next";
import { RewardsScreen } from "@/components/customer/rewards-screen";

export const metadata: Metadata = { title: "Rewards" };

export default function RewardsPage() {
  return <RewardsScreen />;
}
