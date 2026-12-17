import { handle, json } from "@/server/http";
import { exportCustomerData } from "@/server/loyalty";
import { requireCustomer } from "@/server/session";

/** API-C8, INV-12: a JSON download of everything we hold about the customer. */
export const GET = handle(async () => {
  const { accountId } = await requireCustomer();
  const data = await exportCustomerData(accountId);
  const day = data.exportedAt.slice(0, 10);
  return json(data, {
    headers: {
      "Content-Disposition": `attachment; filename="roots-my-data-${day}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
