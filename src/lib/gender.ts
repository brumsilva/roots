import type { Gender } from "./types";

/** Options in the order of EditDetails and BoasVindas. "Not saying" sends null. */
export const GENDER_OPTIONS: { value: Gender | ""; label: string }[] = [
  { value: "", label: "Not saying" },
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "non_binary", label: "Non-binary" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
  { value: "self_described", label: "Other" },
];
