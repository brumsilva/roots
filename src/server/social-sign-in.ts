import "server-only";

/**
 * Sign in with Apple or Google (design handoff: Abertura, SignIn, StGoogle; customer_identities).
 * The flow needs the Services ID / OAuth client and their keys, which don't exist yet
 * (06-decisoes-abertas.md). Until they do, the buttons stay hidden so nobody hits a dead end.
 */
export function socialSignIn(): { apple: boolean; google: boolean } {
  return { apple: false, google: false };
}
