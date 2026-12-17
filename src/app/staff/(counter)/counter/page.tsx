import type { Metadata } from "next";
import { CounterApp } from "@/components/staff/counter-app";

export const metadata: Metadata = { title: "Counter", robots: { index: false } };

export default function CounterPage() {
  return <CounterApp />;
}
