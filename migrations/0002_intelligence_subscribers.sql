-- AXIOMA Intelligence (monthly briefing) — subscriber list and consent record.
-- A person is on the mailing list only when status = 'subscribed'. They get there by confirming the
-- link in a confirmation email (double opt-in) or by accepting a personal invitation link.

CREATE TABLE IF NOT EXISTS intelligence_subscribers (
  subscriber_id          TEXT PRIMARY KEY,                -- e.g. AXI-7KQ4M2PA
  email                  TEXT NOT NULL,
  email_norm             TEXT NOT NULL UNIQUE,            -- lower-cased, trimmed
  first_name             TEXT NOT NULL,
  last_name              TEXT,
  organisation           TEXT,
  job_title              TEXT,
  status                 TEXT NOT NULL,                   -- pending | subscribed | unsubscribed
  source                 TEXT NOT NULL,                   -- website | invitation
  consent_text           TEXT NOT NULL,                   -- the exact wording the person agreed to
  privacy_notice_version TEXT NOT NULL,
  consent_at             TEXT NOT NULL,                   -- when the box was ticked (ISO-8601 UTC)
  confirmed_at           TEXT,                            -- when the subscription became active
  confirm_token_hash     TEXT,                            -- SHA-256 of the emailed confirmation token
  confirm_expires_at     TEXT,
  confirm_sent_at        TEXT,
  unsubscribe_token      TEXT NOT NULL UNIQUE,            -- random; only allows unsubscribing
  unsubscribed_at        TEXT,
  is_test                INTEGER NOT NULL DEFAULT 0,
  created_at             TEXT NOT NULL,
  last_updated           TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_intel_status  ON intelligence_subscribers (status);
CREATE INDEX IF NOT EXISTS idx_intel_confirm ON intelligence_subscribers (confirm_token_hash);
