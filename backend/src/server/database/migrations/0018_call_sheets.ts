import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

/** Phase 8: call sheets (with versions and recipients) and on-set scene progress. */
export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const project = { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("call_sheets", {
    id,
    organization_id: org,
    project_id: project,
    // The schedule day this was made from. Kept loosely: the sheet survives the day being deleted, and is then flagged.
    schedule_id: { type: DataTypes.UUID, allowNull: true, references: { model: "schedules", key: "id" }, onDelete: "SET NULL" },
    day_id: { type: DataTypes.UUID, allowNull: true, references: { model: "schedule_days", key: "id" }, onDelete: "SET NULL" },
    title: { type: DataTypes.TEXT, allowNull: false },
    shoot_date: { type: DataTypes.DATEONLY, allowNull: true },
    day_number: { type: DataTypes.INTEGER, allowNull: true },
    general_call: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "draft" },
    // Everything else on the sheet (scenes, cast calls, locations, notes), validated by the service.
    content: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    // Counts every save; a save made from an older number is refused so two editors cannot overwrite each other.
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    // A fingerprint of the schedule day when the sheet was made or last refreshed, to notice later changes.
    source_signature: { type: DataTypes.TEXT, allowNull: true },
    wrap_notes: { type: DataTypes.TEXT, allowNull: true },
    published_at: { type: DataTypes.DATE, allowNull: true },
    published_by: user,
    created_by: user,
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE call_sheets ADD CONSTRAINT call_sheets_status_check CHECK (status IN ('draft','published'))");
  await sequelize.query("ALTER TABLE call_sheets ADD CONSTRAINT call_sheets_call_check CHECK (general_call IS NULL OR general_call ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')");
  await queryInterface.addIndex("call_sheets", ["organization_id", "project_id", "shoot_date"]);

  await queryInterface.createTable("call_sheet_versions", {
    id,
    organization_id: org,
    call_sheet_id: { type: DataTypes.UUID, allowNull: false, references: { model: "call_sheets", key: "id" }, onDelete: "CASCADE" },
    version: { type: DataTypes.INTEGER, allowNull: false },
    note: { type: DataTypes.TEXT, allowNull: true },
    snapshot: { type: DataTypes.JSONB, allowNull: false },
    created_by: user,
    created_at: now,
  });
  await queryInterface.addIndex("call_sheet_versions", ["call_sheet_id", "created_at"]);

  await queryInterface.createTable("call_sheet_recipients", {
    id,
    organization_id: org,
    call_sheet_id: { type: DataTypes.UUID, allowNull: false, references: { model: "call_sheets", key: "id" }, onDelete: "CASCADE" },
    person_id: { type: DataTypes.UUID, allowNull: false, references: { model: "project_people", key: "id" }, onDelete: "CASCADE" },
    // Set when the person is an organization member: they are notified in the app and confirm there.
    user_id: user,
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "sent" },
    // For people outside the organization: a link whose token is only stored as a hash.
    token_hash: { type: DataTypes.TEXT, allowNull: true, unique: true },
    sent_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
    viewed_at: { type: DataTypes.DATE, allowNull: true },
    acknowledged_at: { type: DataTypes.DATE, allowNull: true },
    // The sheet version they were sent, so a later change shows who has the old one.
    sent_version: { type: DataTypes.INTEGER, allowNull: false },
    created_at: now,
  });
  await sequelize.query("ALTER TABLE call_sheet_recipients ADD CONSTRAINT call_sheet_recipients_status_check CHECK (status IN ('sent','viewed','acknowledged'))");
  await sequelize.query("CREATE UNIQUE INDEX call_sheet_recipients_person_unique ON call_sheet_recipients (call_sheet_id, person_id)");
  await queryInterface.addIndex("call_sheet_recipients", ["organization_id", "user_id"]);

  await queryInterface.createTable("call_sheet_progress", {
    id,
    organization_id: org,
    call_sheet_id: { type: DataTypes.UUID, allowNull: false, references: { model: "call_sheets", key: "id" }, onDelete: "CASCADE" },
    scene_block_id: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "pending" },
    note: { type: DataTypes.TEXT, allowNull: true },
    updated_by: user,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE call_sheet_progress ADD CONSTRAINT call_sheet_progress_status_check CHECK (status IN ('pending','shot','partial','skipped'))");
  await sequelize.query("CREATE UNIQUE INDEX call_sheet_progress_unique ON call_sheet_progress (call_sheet_id, scene_block_id)");
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("call_sheet_progress");
  await queryInterface.dropTable("call_sheet_recipients");
  await queryInterface.dropTable("call_sheet_versions");
  await queryInterface.dropTable("call_sheets");
}
