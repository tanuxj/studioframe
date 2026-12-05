import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

/** Phase 7: cast and crew, locations, project files (documents and media library) and expiring share links. */
export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const project = { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("project_people", {
    id,
    organization_id: org,
    project_id: project,
    kind: { type: DataTypes.TEXT, allowNull: false },
    name: { type: DataTypes.TEXT, allowNull: false },
    // The character a cast member plays, or a crew member's position.
    title: { type: DataTypes.TEXT, allowNull: true },
    department: { type: DataTypes.TEXT, allowNull: true },
    is_head: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    email: { type: DataTypes.TEXT, allowNull: true },
    phone: { type: DataTypes.TEXT, allowNull: true },
    emergency_contact: { type: DataTypes.TEXT, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "active" },
    // A person who is also a member of the organization (so tasks and call sheets can reach them).
    user_id: user,
    // A cast member's breakdown element: this is what ties them to scenes and to their availability.
    element_id: { type: DataTypes.UUID, allowNull: true, references: { model: "breakdown_elements", key: "id" }, onDelete: "SET NULL" },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE project_people ADD CONSTRAINT project_people_kind_check CHECK (kind IN ('cast','crew'))");
  await sequelize.query("ALTER TABLE project_people ADD CONSTRAINT project_people_status_check CHECK (status IN ('active','inactive'))");
  await queryInterface.addIndex("project_people", ["organization_id", "project_id", "kind"]);
  await sequelize.query("CREATE UNIQUE INDEX project_people_element_unique ON project_people (project_id, element_id) WHERE element_id IS NOT NULL");
  await sequelize.query("CREATE UNIQUE INDEX project_people_user_unique ON project_people (project_id, user_id) WHERE user_id IS NOT NULL");

  await queryInterface.createTable("locations", {
    id,
    organization_id: org,
    project_id: project,
    name: { type: DataTypes.TEXT, allowNull: false },
    address: { type: DataTypes.TEXT, allowNull: true },
    kind: { type: DataTypes.TEXT, allowNull: false, defaultValue: "practical" },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "scouting" },
    permit_status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "not_needed" },
    contact_name: { type: DataTypes.TEXT, allowNull: true },
    contact_phone: { type: DataTypes.TEXT, allowNull: true },
    scenes: { type: DataTypes.TEXT, allowNull: true },
    parking_notes: { type: DataTypes.TEXT, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE locations ADD CONSTRAINT locations_kind_check CHECK (kind IN ('practical','studio','exterior','virtual','other'))");
  await sequelize.query("ALTER TABLE locations ADD CONSTRAINT locations_status_check CHECK (status IN ('scouting','shortlisted','approved','booked','rejected'))");
  await sequelize.query("ALTER TABLE locations ADD CONSTRAINT locations_permit_check CHECK (permit_status IN ('not_needed','needed','applied','approved'))");
  await queryInterface.addIndex("locations", ["organization_id", "project_id"]);

  await queryInterface.createTable("project_files", {
    id,
    organization_id: org,
    project_id: project,
    media_asset_id: { type: DataTypes.UUID, allowNull: false, references: { model: "media_assets", key: "id" }, onDelete: "CASCADE" },
    kind: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    category: { type: DataTypes.TEXT, allowNull: false, defaultValue: "other" },
    tags: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    // team: everyone who can see documents. managers: only people who can see sensitive contacts.
    visibility: { type: DataTypes.TEXT, allowNull: false, defaultValue: "team" },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE project_files ADD CONSTRAINT project_files_kind_check CHECK (kind IN ('document','media'))");
  await sequelize.query("ALTER TABLE project_files ADD CONSTRAINT project_files_visibility_check CHECK (visibility IN ('team','managers'))");
  await queryInterface.addIndex("project_files", ["organization_id", "project_id", "kind"]);
  await sequelize.query("CREATE UNIQUE INDEX project_files_asset_unique ON project_files (media_asset_id)");

  await queryInterface.createTable("file_share_links", {
    id,
    organization_id: org,
    file_id: { type: DataTypes.UUID, allowNull: false, references: { model: "project_files", key: "id" }, onDelete: "CASCADE" },
    // Only a hash is stored; the link itself is shown once, when it is made.
    token_hash: { type: DataTypes.TEXT, allowNull: false, unique: true },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
    created_by: user,
    created_at: now,
  });
  await queryInterface.addIndex("file_share_links", ["organization_id", "file_id"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("file_share_links");
  await queryInterface.dropTable("project_files");
  await queryInterface.dropTable("locations");
  await queryInterface.dropTable("project_people");
}
