import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";
// Frozen snapshot of the role keys at the time of this migration. Do not import them from application
// code: changing roles later needs its own migration (tests/unit/roles-schema.test.ts catches drift).
const ROLES = [
  "owner", "administrator", "producer", "production_manager", "director", "screenwriter", "assistant_director",
  "department_head", "agency_producer", "copywriter_creative", "content_creator", "social_producer", "crew_member", "client_viewer",
];
const roleList = ROLES.map((r) => `'${r}'`).join(",");

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };

  await queryInterface.createTable("organizations", {
    id,
    name: { type: DataTypes.TEXT, allowNull: false },
    slug: { type: DataTypes.TEXT, allowNull: false, unique: true },
    created_by: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" },
    created_at: now,
    updated_at: now,
  });

  await queryInterface.createTable("organization_memberships", {
    id,
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" },
    user_id: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "CASCADE" },
    role: { type: DataTypes.TEXT, allowNull: false },
    created_at: now,
    updated_at: now,
  });
  await sequelize.query(`ALTER TABLE organization_memberships ADD CONSTRAINT organization_memberships_role_check CHECK (role IN (${roleList}))`);
  await queryInterface.addConstraint("organization_memberships", { fields: ["organization_id", "user_id"], type: "unique", name: "organization_memberships_org_user_key" });
  await queryInterface.addIndex("organization_memberships", ["user_id"]);

  await queryInterface.createTable("invitations", {
    id,
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" },
    email: { type: "CITEXT", allowNull: false },
    role: { type: DataTypes.TEXT, allowNull: false },
    token_hash: { type: DataTypes.TEXT, allowNull: false, unique: true },
    invited_by: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    accepted_at: { type: DataTypes.DATE, allowNull: true },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
    created_at: now,
  });
  await sequelize.query(`ALTER TABLE invitations ADD CONSTRAINT invitations_role_check CHECK (role IN (${roleList}) AND role <> 'owner')`);
  // At most one open invitation per email per organization.
  await sequelize.query(
    "CREATE UNIQUE INDEX invitations_open_unique ON invitations (organization_id, email) WHERE accepted_at IS NULL AND revoked_at IS NULL",
  );
  await queryInterface.addIndex("invitations", ["organization_id"]);

  await queryInterface.createTable("audit_events", {
    id,
    organization_id: { type: DataTypes.UUID, allowNull: true, references: { model: "organizations", key: "id" }, onDelete: "SET NULL" },
    actor_user_id: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" },
    action: { type: DataTypes.TEXT, allowNull: false },
    target_type: { type: DataTypes.TEXT, allowNull: true },
    target_id: { type: DataTypes.TEXT, allowNull: true },
    metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    ip: { type: DataTypes.TEXT, allowNull: true },
    created_at: now,
  });
  await queryInterface.addIndex("audit_events", ["organization_id", "created_at"]);
  await queryInterface.addIndex("audit_events", ["actor_user_id"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("audit_events");
  await queryInterface.dropTable("invitations");
  await queryInterface.dropTable("organization_memberships");
  await queryInterface.dropTable("organizations");
}
