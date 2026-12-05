# Database schema

PostgreSQL, Sequelize models, migrations in `src/server/database/migrations`. Production schema is never changed by hand.

## Conventions

- Primary key `id uuid`. Timestamps `created_at`, `updated_at timestamptz not null`.
- Table names plural snake_case; columns snake_case.
- Every org-owned row has `organization_id not null` with a foreign key. Project-owned rows also have `project_id`. Repositories require both as arguments.
- Foreign keys are explicit with deliberate `ON DELETE` (cascade for owned children, restrict for shared references).
- Index every foreign key and every common filter; unique constraints for natural keys (e.g. `(organization_id, user_id)` on memberships).
- No binary data in Postgres; files are R2 objects referenced by `media_assets`.
- Money as integer minor units plus a currency code.

## Entity groups

| Group | Tables (planned) | Phase |
|---|---|---|
| Identity | users, sessions, auth_tokens (verify email + reset password), login_attempts | 1 |
| Tenancy | organizations, organization_memberships, invitations, roles, role_permissions | 1 |
| Projects | projects, project_memberships, departments, project_activity | 1 |
| Files | media_assets, file_versions, upload_intents | 1 |
| Jobs / audit | jobs, audit_events, notifications | 1 (jobs, audit), 7/10 (notifications) |
| Writing | screenplays, screenplay_versions, scenes, characters, av_scripts, av_script_rows, short_form_scripts, short_form_beats, platform_targets, comments | 2 |
| Breakdown | breakdown_items (+ categories, scene links) | 3 |
| Visualize | storyboards, storyboard_sequences, storyboard_frames, drawing data/assets, voice_takes, speech_transcripts, sketch_candidates, moodboards, moodboard_items, floor_plans, floor_plan_elements | 4 |
| Shots | shot_lists, shots (migration 0015: one row per shot with a position, camera fields, notes, priority, status, a plain shooting day and nullable links to a screenplay scene, a storyboard frame and a floor plan) | 5 |
| Schedule | schedules, schedule_days, schedule_strips, schedule_unavailability, schedule_versions (migration 0016: days with an optional date and a kind, strips for scenes, meal breaks, company moves and notes, cast dates away tied to breakdown cast elements, JSON snapshots as versions) | 6 |
| Production | cast_crew, locations, tasks, task_assignees, task_links, documents | 7 |
| Shoot | call_sheets, call_sheet_recipients | 8 |
| Money / post | budget_categories, expenses, post_tasks | 9 |

Column-level definitions are added to this file in the same change that adds each migration.

## Tenancy test requirement

For every repository there is an integration test that, with a valid session for org A, requests org B's record by ID and must get "not found".

## Implemented tables

Migrations: `src/server/database/migrations`, tracked in `schema_migrations`.

### users (0001)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | `gen_random_uuid()` |
| email | citext, unique, not null | case-insensitive uniqueness |
| password_hash | text, not null | argon2id (added in step 5) |
| name | text, not null | |
| email_verified_at | timestamptz null | |
| disabled_at | timestamptz null | disabled users cannot sign in |
| created_at, updated_at | timestamptz not null | default `now()` |

### sessions (0002)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK users(id) ON DELETE CASCADE, indexed | |
| token_hash | text, unique | only a hash of the cookie token is stored |
| user_agent, ip | text null | for the active-sessions list |
| expires_at | timestamptz not null, indexed | |
| last_seen_at | timestamptz not null | |
| revoked_at | timestamptz null | sign-out / revoke |
| created_at, updated_at | timestamptz not null | |

### auth_tokens (0003)
Single-use email links. Only a SHA-256 hash of the token is stored.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK users(id) ON DELETE CASCADE | indexed with purpose |
| purpose | text | check: `verify_email` or `reset_password` |
| token_hash | text, unique | |
| expires_at | timestamptz | 24h for verification, 1h for reset |
| used_at | timestamptz null | set atomically on first use |
| created_at | timestamptz | |

### login_attempts (0003)
Failed sign-ins, for throttling (5 per email or 30 per IP in 15 minutes). Cleared for an email on successful sign-in or password reset.
| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| email | citext | indexed with created_at |
| ip | text null | indexed with created_at |
| created_at | timestamptz | |

### organizations (0004)
id uuid pk, name, slug, created_by, timestamps.

### organization_memberships (0004)
id, organization_id, user_id, role (CHECK against the role list), joined_at. Unique (organization_id, user_id); index on user_id.

### invitations (0004)
id, organization_id, email, role (CHECK, never `owner`), token_hash (SHA-256), invited_by, expires_at (7 days), accepted_at, revoked_at. Partial unique index on (organization_id, email) while open, so a new invite replaces the old one.

### audit_events (0004)
id, organization_id, actor_id, action, target_type, target_id, metadata jsonb, created_at. Written in the same transaction as the change.

### upload_intents (0005)
id, organization_id, user_id, purpose, object_key (unique, server-generated), file_name (metadata only), content_type, size_bytes, status (pending/completed/expired, CHECK), expires_at. Index on (status, expires_at) for the sweep.

### media_assets (0005)
id, organization_id, uploaded_by, purpose, object_key (unique), file_name, content_type, size_bytes, created_at, deleted_at (soft delete; the object is removed). `project_id` and versions come with projects (step 8) and the media library (phase 7).

### projects (0006)
id, organization_id (FK, cascade), title, type (CHECK, 13 values), status (CHECK, 6 values), logline, synopsis, genre, format, production_company, client_brand, platform, start_date/end_date (DATE, CHECK end >= start), cover_asset_id (FK media_assets, set null), archived_at, created_by, timestamps. Index (organization_id, archived_at, updated_at). Also adds `audit_events_target_idx` on (target_type, target_id, created_at) for per-project activity.
