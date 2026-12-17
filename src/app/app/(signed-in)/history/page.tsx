import type { Metadata } from "next";
import { HistoryScreen } from "@/components/customer/history-screen";

export const metadata: Metadata = { title: "History" };

export default function HistoryPage() {
  return <HistoryScreen />;
}
