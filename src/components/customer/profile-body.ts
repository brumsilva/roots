import type { UpdateProfileBody } from "@/lib/schemas";
import type { CustomerProfile } from "@/lib/types";

/** PATCH /api/customer/me takes the whole profile (API-C5); this fills in what isn't changing. */
export function profileBody(profile: CustomerProfile, changes: Partial<UpdateProfileBody> = {}): UpdateProfileBody {
  return {
    firstName: profile.first_name,
    lastName: profile.last_name,
    gender: profile.gender,
    phone: profile.phone,
    marketingOptIn: profile.member.marketing_opt_in,
    locationOptIn: profile.member.location_opt_in,
    cardPushOptIn: profile.member.card_push_opt_in ?? true,
    ...changes,
  };
}
