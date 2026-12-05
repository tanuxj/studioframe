import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

/** Phase 9: budget (categories, planned amounts, expenses with receipts) and post-production tracking (items, versions, review comments). */
export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const project = { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  // One row per project that has a budget: just the currency. Amounts are whole minor units (cents) to avoid rounding.
  await queryInterface.createTable("project_budgets", {
    id,
    organization_id: org,
    project_id: { ...project, unique: true },
    currency: { type: DataTypes.TEXT, allowNull: false, defaultValue: "USD" },
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE project_budgets ADD CONSTRAINT project_budgets_currency_check CHECK (currency ~ '^[A-Z]{3}$')");

  await queryInterface.createTable("budget_categories", {
    id,
    organization_id: org,
    project_id: project,
    name: { type: DataTypes.TEXT, allowNull: false },
    department: { type: DataTypes.TEXT, allowNull: true },
    planned_cents: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    notes: { type: DataTypes.TEXT, allowNull: true },
    position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE budget_categories ADD CONSTRAINT budget_categories_planned_check CHECK (planned_cents >= 0)");
  await sequelize.query("CREATE UNIQUE INDEX budget_categories_name_uq ON budget_categories (project_id, lower(name))");

  await queryInterface.createTable("budget_expenses", {
    id,
    organization_id: org,
    project_id: project,
    category_id: { type: DataTypes.UUID, allowNull: false, references: { model: "budget_categories", key: "id" }, onDelete: "CASCADE" },
    vendor: { type: DataTypes.TEXT, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: false },
    amount_cents: { type: DataTypes.BIGINT, allowNull: false },
    spent_on: { type: DataTypes.DATEONLY, allowNull: false },
    notes: { type: DataTypes.TEXT, allowNull: true },
    receipt_asset_id: { type: DataTypes.UUID, allowNull: true, references: { model: "media_assets", key: "id" }, onDelete: "SET NULL" },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE budget_expenses ADD CONSTRAINT budget_expenses_amount_check CHECK (amount_cents >= 0)");
  await queryInterface.addIndex("budget_expenses", ["project_id", "spent_on"]);
  await queryInterface.addIndex("budget_expenses", ["category_id"]);

  await queryInterface.createTable("post_items", {
    id,
    organization_id: org,
    project_id: project,
    kind: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    // Deliverables: the technical spec the delivery must meet (format, resolution, loudness...).
    spec: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "todo" },
    department: { type: DataTypes.TEXT, allowNull: true },
    assignee_person_id: { type: DataTypes.UUID, allowNull: true, references: { model: "project_people", key: "id" }, onDelete: "SET NULL" },
    due_date: { type: DataTypes.DATEONLY, allowNull: true },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE post_items ADD CONSTRAINT post_items_kind_check CHECK (kind IN ('editing','vfx','sound','music','color','subtitles','deliverable','other'))");
  await sequelize.query("ALTER TABLE post_items ADD CONSTRAINT post_items_status_check CHECK (status IN ('todo','in_progress','in_review','changes_requested','approved','delivered'))");
  await queryInterface.addIndex("post_items", ["organization_id", "project_id", "kind"]);

  await queryInterface.createTable("post_versions", {
    id,
    organization_id: org,
    item_id: { type: DataTypes.UUID, allowNull: false, references: { model: "post_items", key: "id" }, onDelete: "CASCADE" },
    version: { type: DataTypes.INTEGER, allowNull: false },
    label: { type: DataTypes.TEXT, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    media_asset_id: { type: DataTypes.UUID, allowNull: true, references: { model: "media_assets", key: "id" }, onDelete: "SET NULL" },
    // Known length of the cut, in milliseconds; timecode comments cannot go past it.
    duration_ms: { type: DataTypes.INTEGER, allowNull: true },
    decision: { type: DataTypes.TEXT, allowNull: false, defaultValue: "pending" },
    decided_by: user,
    decided_at: { type: DataTypes.DATE, allowNull: true },
    decision_note: { type: DataTypes.TEXT, allowNull: true },
    created_by: user,
    created_at: now,
  });
  await sequelize.query("ALTER TABLE post_versions ADD CONSTRAINT post_versions_decision_check CHECK (decision IN ('pending','approved','changes_requested'))");
  await sequelize.query("CREATE UNIQUE INDEX post_versions_item_version_uq ON post_versions (item_id, version)");

  await queryInterface.createTable("post_comments", {
    id,
    organization_id: org,
    version_id: { type: DataTypes.UUID, allowNull: false, references: { model: "post_versions", key: "id" }, onDelete: "CASCADE" },
    body: { type: DataTypes.TEXT, allowNull: false },
    timecode_ms: { type: DataTypes.INTEGER, allowNull: true },
    resolved: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE post_comments ADD CONSTRAINT post_comments_tc_check CHECK (timecode_ms IS NULL OR timecode_ms >= 0)");
  await queryInterface.addIndex("post_comments", ["version_id", "timecode_ms"]);
}

export async function down({ queryInterface }: MigrationContext) {
  for (const t of ["post_comments", "post_versions", "post_items", "budget_expenses", "budget_categories", "project_budgets"]) await queryInterface.dropTable(t);
}
