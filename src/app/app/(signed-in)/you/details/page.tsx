import type { Metadata } from "next";
import { EditDetailsScreen } from "@/components/customer/edit-details-screen";

export const metadata: Metadata = { title: "Your details" };

export default function DetailsPage() {
  return <EditDetailsScreen />;
}
