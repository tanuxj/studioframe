import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

/** Dates a crew member or a location cannot be used (cast availability stays in schedule_unavailability, tied to the breakdown). */
export async function up({ sequelize, queryInterface }: MigrationContext) {
  await queryInterface.createTable("schedule_resource_unavailability", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" },
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    kind: { type: DataTypes.TEXT, allowNull: false },
    person_id: { type: DataTypes.UUID, allowNull: true, references: { model: "project_people", key: "id" }, onDelete: "CASCADE" },
    location_id: { type: DataTypes.UUID, allowNull: true, references: { model: "locations", key: "id" }, onDelete: "CASCADE" },
    date_from: { type: DataTypes.DATEONLY, allowNull: false },
    date_to: { type: DataTypes.DATEONLY, allowNull: false },
    note: { type: DataTypes.TEXT, allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
  });
  await sequelize.query("ALTER TABLE schedule_resource_unavailability ADD CONSTRAINT schedule_resource_unavailability_range_check CHECK (date_to >= date_from)");
  await sequelize.query(
    "ALTER TABLE schedule_resource_unavailability ADD CONSTRAINT schedule_resource_unavailability_subject_check CHECK ((kind = 'crew' AND person_id IS NOT NULL AND location_id IS NULL) OR (kind = 'location' AND location_id IS NOT NULL AND person_id IS NULL))",
  );
  await queryInterface.addIndex("schedule_resource_unavailability", ["organization_id", "project_id"]);
  await queryInterface.addIndex("schedule_resource_unavailability", ["person_id"]);
  await queryInterface.addIndex("schedule_resource_unavailability", ["location_id"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("schedule_resource_unavailability");
}
