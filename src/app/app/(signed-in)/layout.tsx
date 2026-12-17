import { Suspense } from "react";
import { CustomerProvider } from "@/components/customer/customer-context";
import { HomeLoading } from "@/components/customer/home-screen";
import { StampCelebrations } from "@/components/customer/stamp-in";
import { activePromotions, getCustomerProfile } from "@/server/loyalty";
import { requireCustomerPage } from "@/server/session";

// The session is read at request time, so it streams in behind Suspense (Cache Components).
async function CustomerGate({ children }: { children: React.ReactNode }) {
  const { accountId } = await requireCustomerPage("/app");
  const [profile, promotions] = await Promise.all([getCustomerProfile(accountId), activePromotions()]);
  if (!profile) return <HomeLoading />;
  return (
    <CustomerProvider initialProfile={profile} initialPromotions={promotions}>
      {children}
      <StampCelebrations />
    </CustomerProvider>
  );
}

export default function SignedInLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<HomeLoading />}>
      <CustomerGate>{children}</CustomerGate>
    </Suspense>
  );
}
