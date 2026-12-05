import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export type TakeStatus = "queued" | "generating" | "ready" | "failed" | "accepted" | "discarded";

export class SketchTake extends Model<InferAttributes<SketchTake>, InferCreationAttributes<SketchTake>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare storyboardId: string;
  declare frameId: string;
  declare sceneScriptId: CreationOptional<string | null>;
  declare sceneBlockId: CreationOptional<string | null>;
  declare parentTakeId: CreationOptional<string | null>;
  declare source: "voice" | "text" | "mixed";
  declare transcript: string;
  declare refinement: CreationOptional<string | null>;
  declare style: string;
  declare promptSummary: string;
  declare status: CreationOptional<TakeStatus>;
  declare error: CreationOptional<string | null>;
  declare provider: CreationOptional<string | null>;
  declare attempts: CreationOptional<number>;
  declare imageAssetId: CreationOptional<string | null>;
  declare audioAssetId: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare startedAt: CreationOptional<Date | null>;
  declare finishedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

SketchTake.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    storyboardId: { type: DataTypes.UUID, allowNull: false },
    frameId: { type: DataTypes.UUID, allowNull: false },
    sceneScriptId: DataTypes.UUID,
    sceneBlockId: DataTypes.TEXT,
    parentTakeId: DataTypes.UUID,
    source: { type: DataTypes.TEXT, allowNull: false },
    transcript: { type: DataTypes.TEXT, allowNull: false },
    refinement: DataTypes.TEXT,
    style: { type: DataTypes.TEXT, allowNull: false },
    promptSummary: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "queued" },
    error: DataTypes.TEXT,
    provider: DataTypes.TEXT,
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    imageAssetId: DataTypes.UUID,
    audioAssetId: DataTypes.UUID,
    createdBy: DataTypes.UUID,
    startedAt: DataTypes.DATE,
    finishedAt: DataTypes.DATE,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "SketchTake", tableName: "sketch_takes" },
);
