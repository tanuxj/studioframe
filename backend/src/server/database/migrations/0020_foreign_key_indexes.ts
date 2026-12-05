import type { MigrationContext } from "../migrator";

/**
 * Phase 10: indexes on foreign keys that pointed at a parent but had no index of their own. Without them, deleting a
 * project, a script, a schedule or an organization scans each child table, and "my tasks" style lookups by user scan too.
 *
 * Deliberately not indexed: the audit columns (created_by, updated_by and similar) and asset references. They only matter
 * when an account is deleted, which is rare, and an index on each would slow every write for no everyday gain.
 *
 * On a large live database run this in a quiet period: each statement briefly blocks writes to its table.
 */
const INDEXES: [table: string, column: string][] = [
  ["upload_intents", "user_id"],
  ["scripts", "project_id"],
  ["script_revisions", "organization_id"],
  ["breakdown_scenes", "organization_id"],
  ["breakdown_scenes", "project_id"],
  ["breakdown_items", "project_id"],
  ["storyboards", "project_id"],
  ["storyboard_sequences", "organization_id"],
  ["storyboard_sequences", "scene_script_id"],
  ["storyboard_frames", "scene_script_id"],
  ["storyboard_frames", "sequence_id"],
  ["moodboards", "project_id"],
  ["moodboard_members", "organization_id"],
  ["moodboard_members", "user_id"],
  ["floor_plans", "project_id"],
  ["floor_plans", "scene_script_id"],
  ["sketch_takes", "project_id"],
  ["sketch_takes", "scene_script_id"],
  ["sketch_takes", "storyboard_id"],
  ["sketch_takes", "frame_id"],
  ["sketch_takes", "parent_take_id"],
  ["comments", "project_id"],
  ["comments", "script_id"],
  ["tasks", "project_id"],
  ["tasks", "script_id"],
  ["task_assignees", "user_id"],
  ["notifications", "organization_id"],
  ["shot_lists", "project_id"],
  ["shots", "scene_script_id"],
  ["schedules", "project_id"],
  ["schedules", "script_id"],
  ["schedule_unavailability", "project_id"],
  ["schedule_versions", "schedule_id"],
  ["project_people", "element_id"],
  ["project_people", "user_id"],
  ["locations", "project_id"],
  ["project_files", "project_id"],
  ["file_share_links", "file_id"],
  ["call_sheets", "project_id"],
  ["call_sheets", "schedule_id"],
  ["call_sheets", "day_id"],
  ["call_sheet_versions", "organization_id"],
  ["call_sheet_recipients", "person_id"],
  ["call_sheet_recipients", "user_id"],
  ["call_sheet_progress", "organization_id"],
  ["project_budgets", "organization_id"],
  ["budget_categories", "organization_id"],
  ["budget_expenses", "organization_id"],
  ["post_items", "project_id"],
  ["post_items", "assignee_person_id"],
  ["post_versions", "organization_id"],
  ["post_comments", "organization_id"],
];

export async function up({ sequelize }: MigrationContext) {
  for (const [table, column] of INDEXES) {
    await sequelize.query(`CREATE INDEX IF NOT EXISTS ${table}_${column}_fk_idx ON ${table} (${column})`);
  }
}

export async function down({ sequelize }: MigrationContext) {
  for (const [table, column] of INDEXES) await sequelize.query(`DROP INDEX IF EXISTS ${table}_${column}_fk_idx`);
}
