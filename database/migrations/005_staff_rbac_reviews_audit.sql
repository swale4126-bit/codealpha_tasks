-- ============================================================================
-- Migration 005: Staff Accounts, Granular Permissions, Account Security Tokens,
--                Review Moderation, and Immutable Operational Audit Log
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Expand users with staff/manager roles, granular permissions & security tokens
-- ----------------------------------------------------------------------------
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_role;
ALTER TABLE users
    ADD CONSTRAINT chk_users_role CHECK (role IN ('customer', 'staff', 'manager', 'admin'));

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS verification_token_hash VARCHAR(128),
    ADD COLUMN IF NOT EXISTS verification_token_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reset_token_hash VARCHAR(128),
    ADD COLUMN IF NOT EXISTS reset_token_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS admin_notes TEXT;

UPDATE users
SET email_verified = TRUE,
    verified_at = COALESCE(verified_at, NOW())
WHERE email IN ('admin@koramarket.com', 'amina@koramarket.com', 'daniel@koramarket.com');

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_reset_token ON users (reset_token_hash) WHERE reset_token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_verify_token ON users (verification_token_hash) WHERE verification_token_hash IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. Enhance reviews with moderation status and merchant response
-- ----------------------------------------------------------------------------
ALTER TABLE reviews
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'approved',
    ADD COLUMN IF NOT EXISTS admin_reply TEXT,
    ADD COLUMN IF NOT EXISTS moderated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;

ALTER TABLE reviews DROP CONSTRAINT IF EXISTS chk_reviews_status;
ALTER TABLE reviews
    ADD CONSTRAINT chk_reviews_status CHECK (status IN ('pending', 'approved', 'hidden', 'flagged'));

CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. Immutable operational audit_logs table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id            SERIAL PRIMARY KEY,
    actor_user_id INTEGER,
    actor_email   VARCHAR(255),
    actor_role    VARCHAR(30),
    action        VARCHAR(80)  NOT NULL,
    resource_type VARCHAR(50)  NOT NULL,
    resource_id   INTEGER,
    summary       TEXT         NOT NULL,
    metadata      JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs (resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_user_id);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Operational audit logs are append-only and cannot be modified or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

COMMIT;
