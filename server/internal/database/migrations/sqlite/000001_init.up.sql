-- Profer SQLite Schema

-- Projects
CREATE TABLE IF NOT EXISTS projects
(
    id                  TEXT PRIMARY KEY,
    name                TEXT     NOT NULL,
    slug                TEXT     NOT NULL UNIQUE,
    storage_used_bytes  INTEGER  NOT NULL DEFAULT 0,
    storage_limit_bytes INTEGER  NOT NULL DEFAULT 0,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_projects_storage_used ON projects (storage_used_bytes DESC);

-- Insert default project
INSERT OR IGNORE INTO projects (id, name, slug, created_at, updated_at)
VALUES ('default', 'Default', 'default', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- API Tokens
CREATE TABLE IF NOT EXISTS api_tokens
(
    id           TEXT PRIMARY KEY,
    project_id   TEXT     NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    name         TEXT     NOT NULL,
    key_hash     TEXT     NOT NULL,
    key_prefix   TEXT     NOT NULL,
    last_used_at DATETIME,
    expires_at   DATETIME,
    created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revoked_at   DATETIME
);

CREATE INDEX IF NOT EXISTS idx_api_tokens_project_id ON api_tokens (project_id);
CREATE INDEX IF NOT EXISTS idx_api_tokens_key_prefix ON api_tokens (key_prefix);

-- Targets
CREATE TABLE IF NOT EXISTS targets
(
    id          TEXT PRIMARY KEY,
    project_id  TEXT     REFERENCES projects (id) ON DELETE SET NULL,
    name        TEXT     NOT NULL,
    labels      TEXT     NOT NULL DEFAULT '{}',
    config      TEXT     NOT NULL DEFAULT '{}',
    archived_at DATETIME,
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_targets_project_id ON targets (project_id);

-- Target Statuses
CREATE TABLE IF NOT EXISTS target_statuses
(
    target_id      TEXT PRIMARY KEY REFERENCES targets (id) ON DELETE CASCADE,
    last_scrape_at DATETIME DEFAULT NULL,
    next_scrape_at DATETIME DEFAULT (datetime('now')),
    last_error     TEXT     DEFAULT '',
    locked_until   DATETIME DEFAULT NULL,
    locked_by      TEXT     DEFAULT '',
    last_seen_at   DATETIME DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_target_statuses_scrape_schedule
    ON target_statuses (next_scrape_at, locked_until);

CREATE INDEX IF NOT EXISTS idx_target_statuses_last_seen_at
    ON target_statuses (last_seen_at);

-- Profiles
CREATE TABLE IF NOT EXISTS profiles
(
    id            TEXT PRIMARY KEY,
    target_id     TEXT     NOT NULL REFERENCES targets (id) ON DELETE CASCADE,
    profile_type  TEXT     NOT NULL,
    storage_path  TEXT     NOT NULL,
    size_bytes    INTEGER  NOT NULL,
    duration_ns   INTEGER  NOT NULL DEFAULT 0,
    collected_at  DATETIME NOT NULL,
    metadata      TEXT     NOT NULL DEFAULT '{}',
    total_value   INTEGER  NOT NULL DEFAULT 0,
    unit          TEXT     NOT NULL DEFAULT '',
    sample_values TEXT     NOT NULL DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_profiles_target_id ON profiles (target_id);
CREATE INDEX IF NOT EXISTS idx_profiles_profile_type ON profiles (profile_type);
CREATE INDEX IF NOT EXISTS idx_profiles_collected_at ON profiles (collected_at);

-- Metrics
CREATE TABLE IF NOT EXISTS metrics
(
    id            TEXT PRIMARY KEY,
    target_id     TEXT     NOT NULL REFERENCES targets (id) ON DELETE CASCADE,
    profile_type  TEXT     NOT NULL,
    timestamp     DATETIME NOT NULL,
    total_samples INTEGER  NOT NULL DEFAULT 0,
    total_value   INTEGER  NOT NULL DEFAULT 0,
    top_functions TEXT     NOT NULL DEFAULT '[]',
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_metrics_target_id ON metrics (target_id);
CREATE INDEX IF NOT EXISTS idx_metrics_timestamp ON metrics (timestamp);

-- Storage Settings
CREATE TABLE IF NOT EXISTS storage_settings
(
    id                        TEXT PRIMARY KEY  DEFAULT 'default',
    total_storage_limit_bytes INTEGER  NOT NULL DEFAULT 107374182400, -- 100 GB
    total_storage_used_bytes  INTEGER  NOT NULL DEFAULT 0,
    created_at                DATETIME NOT NULL DEFAULT (datetime('now')),
    updated_at                DATETIME NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO storage_settings (id, total_storage_limit_bytes, total_storage_used_bytes)
VALUES ('default', 107374182400, 0);

-- Dashboard Settings (chart layouts)
CREATE TABLE IF NOT EXISTS dashboard_settings
(
    target_id        TEXT PRIMARY KEY REFERENCES targets (id) ON DELETE CASCADE,
    grid_layouts     TEXT     NOT NULL DEFAULT '{}',
    chart_settings   TEXT     NOT NULL DEFAULT '{}',
    selected_metrics TEXT     NOT NULL DEFAULT '{}',
    created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_dashboard_settings_target_id ON dashboard_settings (target_id);
