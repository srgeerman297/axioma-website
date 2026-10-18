-- AI in Compliance Masterclass 2026 — registration system of record.
-- Seat confirmation is driven by payment reconciliation, never by form submission.

CREATE TABLE IF NOT EXISTS registrations (
  registration_id        TEXT PRIMARY KEY,                -- e.g. AIC26-7KQ4M2
  created_at             TEXT NOT NULL,                   -- ISO-8601 UTC
  event_code             TEXT NOT NULL,
  full_name              TEXT NOT NULL,
  email                  TEXT NOT NULL,
  email_norm             TEXT NOT NULL,                   -- lower-cased, trimmed; duplicate checks
  phone                  TEXT,
  organization           TEXT,
  job_title              TEXT,
  participant_category   TEXT,                            -- professional | student | other
  attendee_count         INTEGER NOT NULL DEFAULT 1,
  participant_names      TEXT,                            -- newline-separated additional attendees
  topic_interest         TEXT,                            -- comma-separated
  billing_required       INTEGER NOT NULL DEFAULT 0,
  billing_name           TEXT,
  invoice_email          TEXT,
  billing_address        TEXT,
  tax_id                 TEXT,
  access_request         TEXT,                            -- accessibility / dietary; event use only
  applied_rate           INTEGER NOT NULL,                -- AWG per participant, quoted at submission
  currency               TEXT NOT NULL DEFAULT 'AWG',
  quoted_total           INTEGER NOT NULL,
  discount_reason        TEXT,                            -- early_bird_provisional | early_bird | none
  payment_status         TEXT NOT NULL DEFAULT 'pending', -- pending | paid | refunded
  registration_status    TEXT NOT NULL DEFAULT 'payment_pending',
                                                          -- submitted | payment_pending | paid_confirmed
                                                          -- | waitlisted | cancelled | refunded
  invoice_reference      TEXT,
  payment_received_at    TEXT,
  amount_received        INTEGER,
  shufti_opt_in          INTEGER NOT NULL DEFAULT 0,
  marketing_opt_in       INTEGER NOT NULL DEFAULT 0,
  terms_accepted         INTEGER NOT NULL DEFAULT 0,
  consent_timestamp      TEXT NOT NULL,
  privacy_notice_version TEXT NOT NULL,
  source_campaign        TEXT,                            -- utm_source/medium/campaign
  idempotency_key        TEXT UNIQUE,
  ack_email_status       TEXT,                            -- sent | failed | not_configured
  admin_email_status     TEXT,
  confirmation_sent_at   TEXT,
  shufti_followup_sent_at TEXT,
  is_test                INTEGER NOT NULL DEFAULT 0,
  notes                  TEXT,
  last_updated           TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reg_email   ON registrations (event_code, email_norm);
CREATE INDEX IF NOT EXISTS idx_reg_status  ON registrations (event_code, registration_status);
CREATE INDEX IF NOT EXISTS idx_reg_paid_at ON registrations (event_code, payment_received_at);

CREATE TABLE IF NOT EXISTS audit_log (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_id  TEXT,
  at               TEXT NOT NULL,
  actor            TEXT NOT NULL,                         -- public | admin | system
  action           TEXT NOT NULL,
  detail           TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_reg ON audit_log (registration_id);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket        TEXT PRIMARY KEY,                         -- hashed IP + window
  count         INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL                          -- epoch seconds
);
