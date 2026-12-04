import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";
import type { ProjectStatus, ProjectType } from "../../../modules/projects/types";

export class Project extends Model<InferAttributes<Project>, InferCreationAttributes<Project>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare title: string;
  declare type: ProjectType;
  declare status: CreationOptional<ProjectStatus>;
  declare logline: CreationOptional<string | null>;
  declare synopsis: CreationOptional<string | null>;
  declare genre: CreationOptional<string | null>;
  declare format: CreationOptional<string | null>;
  declare productionCompany: CreationOptional<string | null>;
  declare clientBrand: CreationOptional<string | null>;
  declare platform: CreationOptional<string | null>;
  declare startDate: CreationOptional<string | null>;
  declare endDate: CreationOptional<string | null>;
  declare coverAssetId: CreationOptional<string | null>;
  declare archivedAt: CreationOptional<Date | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Project.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    type: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "development" },
    logline: DataTypes.TEXT,
    synopsis: DataTypes.TEXT,
    genre: DataTypes.TEXT,
    format: DataTypes.TEXT,
    productionCompany: DataTypes.TEXT,
    clientBrand: DataTypes.TEXT,
    platform: DataTypes.TEXT,
    startDate: DataTypes.DATEONLY,
    endDate: DataTypes.DATEONLY,
    coverAssetId: DataTypes.UUID,
    archivedAt: DataTypes.DATE,
    createdBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Project", tableName: "projects" },
);
