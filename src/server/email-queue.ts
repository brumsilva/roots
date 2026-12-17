import "server-only";
import { type Db, pool, query } from "./db";
import { env } from "./env";

// Emails go out after the response, through a queue (design handoff: "Push, Wallet e e-mail saem
// depois da resposta, por fila"). The provider is still an open decision (06-decisoes-abertas.md, #3),
// so there is no transport in production yet: jobs wait in the queue until one is configured.
// In development the message is printed to the server log, so the flows can be tried end to end.

export type EmailTemplate = "password_reset" | "staff_invite" | "data_export" | "confirm_email";

export async function enqueueEmail(
  recipient: string,
  template: EmailTemplate,
  payload: Record<string, unknown>,
  db: Db = pool(),
): Promise<void> {
  await query(
    `INSERT INTO email_queue (recipient, template, payload) VALUES ($1, $2, $3)`,
    [recipient, template, payload],
    db,
  );
}

type Job = {
  id: string;
  recipient: string;
  template: EmailTemplate;
  payload: Record<string, unknown>;
  attempts: number;
};

/** Sends what is due. With no transport, nothing leaves the queue outside development. */
export async function processEmailQueue(limit = 10): Promise<number> {
  if (env().NODE_ENV !== "development") return 0;
  const jobs = await query<Job>(
    `UPDATE email_queue SET locked_until = now() + interval '2 minutes', attempts = attempts + 1
      WHERE id IN (SELECT id FROM email_queue
                    WHERE sent_at IS NULL AND next_attempt_at <= now()
                      AND (locked_until IS NULL OR locked_until < now())
                    ORDER BY next_attempt_at
                    LIMIT $1 FOR UPDATE SKIP LOCKED)
      RETURNING id, recipient, template, payload, attempts`,
    [limit],
  );
  for (const job of jobs) {
    // Development only: the link goes to the terminal running `next dev`, never to a URL or a client.
    console.info(`[email:${job.template}] to ${job.recipient}`, job.payload);
    await query(`UPDATE email_queue SET sent_at = now(), locked_until = NULL WHERE id = $1`, [job.id]);
  }
  return jobs.length;
}
