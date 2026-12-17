import type { Metadata } from "next";
import { YourDataScreen } from "@/components/customer/your-data-screen";

export const metadata: Metadata = { title: "Your data" };

export default function YourDataPage() {
  return <YourDataScreen />;
}
