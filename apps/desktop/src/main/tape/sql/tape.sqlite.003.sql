-- Tape schema migration 3 — SQLite dialect.
-- Source of truth: docs/features/session-basics/spec.md §存盘, the sql block with
-- CREATE TABLE session_meta. Migrations 1 and 2 are never edited. This one only creates the table;
-- the one-time VACUUM of a database that was written before it runs in the store, not here.
-- The Postgres twin is apps/server/sql/tape.postgres.003.sql; scripts/check-tape-schema.mjs pairs
-- the two by migration number and anchors this file to the spec block, as part of `pnpm lint`.

CREATE TABLE session_meta (
  tenant_id   TEXT    NOT NULL,
  session_id  TEXT    NOT NULL,  -- 根会话
  title       TEXT,              -- 改过的标题；NULL = 默认标题
  pinned_at   INTEGER,           -- 置顶时刻（毫秒）；NULL = 没置顶
  archived_at INTEGER,           -- 归档时刻（毫秒）；NULL = 没归档
  unread      INTEGER NOT NULL DEFAULT 0 CHECK (unread IN (0, 1)),
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (tenant_id, session_id),
  CHECK (archived_at IS NULL OR pinned_at IS NULL)  -- 已归档的不能置顶
) STRICT;
