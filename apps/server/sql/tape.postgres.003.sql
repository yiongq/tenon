-- Tape schema migration 3 — Postgres dialect.
-- THIS FILE IS NOT EXECUTED before phase 6b; it exists so scripts/check-tape-schema.mjs can prove, as
-- part of `pnpm lint`, that migration 3 is portable. Its twin is
-- apps/desktop/src/main/tape/sql/tape.sqlite.003.sql, and the only differences allowed are the ones
-- registered in the checker (no STRICT, INTEGER → BIGINT). Migrations 1 and 2 are never edited.

CREATE TABLE session_meta (
  tenant_id   TEXT   NOT NULL,
  session_id  TEXT   NOT NULL,  -- 根会话
  title       TEXT,             -- 改过的标题；NULL = 默认标题
  pinned_at   BIGINT,           -- 置顶时刻（毫秒）；NULL = 没置顶
  archived_at BIGINT,           -- 归档时刻（毫秒）；NULL = 没归档
  unread      BIGINT NOT NULL DEFAULT 0 CHECK (unread IN (0, 1)),
  updated_at  BIGINT NOT NULL,
  PRIMARY KEY (tenant_id, session_id),
  CHECK (archived_at IS NULL OR pinned_at IS NULL)  -- 已归档的不能置顶
);
