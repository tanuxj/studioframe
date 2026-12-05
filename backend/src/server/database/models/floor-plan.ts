import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export class FloorPlan extends Model<InferAttributes<FloorPlan>, InferCreationAttributes<FloorPlan>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare title: string;
  declare sceneScriptId: CreationOptional<string | null>;
  declare sceneBlockId: CreationOptional<string | null>;
  declare doc: unknown;
  declare version: CreationOptional<number>;
  declare createdBy: string | null;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

FloorPlan.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    sceneScriptId: DataTypes.UUID,
    sceneBlockId: DataTypes.TEXT,
    doc: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    createdBy: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "FloorPlan", tableName: "floor_plans" },
);
