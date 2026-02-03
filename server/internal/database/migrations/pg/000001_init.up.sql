-- Profer PostgreSQL Schema

-- Projects
CREATE TABLE IF NOT EXISTS projects
(
    id                  TEXT PRIMARY KEY,
    name                TEXT        NOT NULL,
    slug                TEXT        NOT NULL UNIQUE,
    storage_used_bytes  BIGINT      NOT NULL DEFAULT 0,
    storage_limit_bytes BIGINT      NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_storage_used ON projects (storage_used_bytes DESC);

-- Insert default project
INSERT INTO projects (id, name, slug, created_at, updated_at)
VALUES ('default', 'Default', 'default', NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- API Tokens
CREATE TABLE IF NOT EXISTS api_tokens
(
    id           TEXT PRIMARY KEY,
    project_id   TEXT        NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    name         TEXT        NOT NULL,
    key_hash     TEXT        NOT NULL,
    key_prefix   TEXT        NOT NULL,
    last_used_at TIMESTAMPTZ,
    expires_at   TIMESTAMPTZ,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_api_tokens_project_id ON api_tokens (project_id);
CREATE INDEX IF NOT EXISTS idx_api_tokens_key_prefix ON api_tokens (key_prefix);

-- Targets
CREATE TABLE IF NOT EXISTS targets
(
    id          VARCHAR(32) PRIMARY KEY,
    project_id  TEXT         REFERENCES projects (id) ON DELETE SET NULL,
    name        VARCHAR(255) NOT NULL,
    labels      JSONB        NOT NULL DEFAULT '{}',
    config      JSONB        NOT NULL DEFAULT '{}',
    archived_at TIMESTAMPTZ,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_targets_project_id ON targets (project_id);

-- Target Statuses
CREATE TABLE IF NOT EXISTS target_statuses
(
    target_id      VARCHAR(32) PRIMARY KEY REFERENCES targets (id) ON DELETE CASCADE,
    last_scrape_at TIMESTAMPTZ DEFAULT NULL,
    next_scrape_at TIMESTAMPTZ DEFAULT NOW(),
    last_error     TEXT        DEFAULT '',
    locked_until   TIMESTAMPTZ DEFAULT NULL,
    locked_by      TEXT        DEFAULT '',
    last_seen_at   TIMESTAMPTZ DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_target_statuses_scrape_schedule
    ON target_statuses (next_scrape_at, locked_until)
    WHERE locked_until IS NULL OR locked_until < NOW();

CREATE INDEX IF NOT EXISTS idx_target_statuses_last_seen_at
    ON target_statuses (last_seen_at);

-- Profiles
CREATE TABLE IF NOT EXISTS profiles
(
    id            VARCHAR(32) PRIMARY KEY,
    target_id     VARCHAR(32)  NOT NULL REFERENCES targets (id) ON DELETE CASCADE,
    type          VARCHAR(50)  NOT NULL,
    storage_path  VARCHAR(500) NOT NULL,
    size          BIGINT       NOT NULL,
    duration_ns   BIGINT       NOT NULL DEFAULT 0,
    collected_at  TIMESTAMPTZ  NOT NULL,
    metadata      JSONB        NOT NULL DEFAULT '{}',
    total_value   BIGINT       NOT NULL DEFAULT 0,
    unit          VARCHAR(50)  NOT NULL DEFAULT '',
    sample_values JSONB        NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_profiles_target_id ON profiles (target_id);
CREATE INDEX IF NOT EXISTS idx_profiles_type ON profiles (type);
CREATE INDEX IF NOT EXISTS idx_profiles_collected_at ON profiles (collected_at);
CREATE INDEX IF NOT EXISTS idx_profiles_target_type_time ON profiles (target_id, type, collected_at DESC);

-- Metrics
CREATE TABLE IF NOT EXISTS metrics
(
    id        VARCHAR(32) PRIMARY KEY,
    target_id VARCHAR(32) NOT NULL REFERENCES targets (id) ON DELETE CASCADE,
    type      VARCHAR(50) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL,
    values    JSONB       NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_metrics_target_id ON metrics (target_id);
CREATE INDEX IF NOT EXISTS idx_metrics_timestamp ON metrics (timestamp);

-- Storage Settings
CREATE TABLE IF NOT EXISTS storage_settings
(
    id                        TEXT PRIMARY KEY     DEFAULT 'default',
    total_storage_limit_bytes BIGINT      NOT NULL DEFAULT 107374182400, -- 100 GB
    total_storage_used_bytes  BIGINT      NOT NULL DEFAULT 0,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO storage_settings (id, total_storage_limit_bytes, total_storage_used_bytes, created_at, updated_at)
VALUES ('default', 107374182400, 0, NOW(), NOW())
ON CONFLICT (id) DO NOTHING;

-- Dashboard Settings (chart layouts)
CREATE TABLE IF NOT EXISTS dashboard_settings
(
    target_id        TEXT PRIMARY KEY REFERENCES targets (id) ON DELETE CASCADE,
    grid_layouts     JSONB       NOT NULL DEFAULT '{}',
    chart_settings   JSONB       NOT NULL DEFAULT '{}',
    selected_metrics JSONB       NOT NULL DEFAULT '{}',
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dashboard_settings_target_id ON dashboard_settings (target_id);
