import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export class Moodboard extends Model<InferAttributes<Moodboard>, InferCreationAttributes<Moodboard>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare title: string;
  declare visibility: CreationOptional<string>;
  declare doc: unknown;
  declare version: CreationOptional<number>;
  declare createdBy: string | null;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Moodboard.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    visibility: { type: DataTypes.TEXT, allowNull: false, defaultValue: "project" },
    doc: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    createdBy: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Moodboard", tableName: "moodboards" },
);

export class MoodboardMember extends Model<InferAttributes<MoodboardMember>, InferCreationAttributes<MoodboardMember>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare moodboardId: string;
  declare userId: string;
  declare createdAt: CreationOptional<Date>;
}

MoodboardMember.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    moodboardId: { type: DataTypes.UUID, allowNull: false },
    userId: { type: DataTypes.UUID, allowNull: false },
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "MoodboardMember", tableName: "moodboard_members", updatedAt: false },
);
