import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export class Storyboard extends Model<InferAttributes<Storyboard>, InferCreationAttributes<Storyboard>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare title: string;
  declare aspect: string;
  declare createdBy: string | null;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Storyboard.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    aspect: { type: DataTypes.TEXT, allowNull: false },
    createdBy: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Storyboard", tableName: "storyboards" },
);

export class StoryboardSequence extends Model<InferAttributes<StoryboardSequence>, InferCreationAttributes<StoryboardSequence>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare storyboardId: string;
  declare title: string;
  declare position: number;
  declare sceneScriptId: CreationOptional<string | null>;
  declare sceneBlockId: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

StoryboardSequence.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    storyboardId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    position: { type: DataTypes.INTEGER, allowNull: false },
    sceneScriptId: DataTypes.UUID,
    sceneBlockId: DataTypes.TEXT,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "StoryboardSequence", tableName: "storyboard_sequences" },
);

export class StoryboardFrame extends Model<InferAttributes<StoryboardFrame>, InferCreationAttributes<StoryboardFrame>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare storyboardId: string;
  declare sequenceId: string;
  declare position: number;
  declare description: CreationOptional<string | null>;
  declare shotNote: CreationOptional<string | null>;
  declare sceneScriptId: CreationOptional<string | null>;
  declare sceneBlockId: CreationOptional<string | null>;
  declare drawing: unknown;
  declare version: CreationOptional<number>;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

StoryboardFrame.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    storyboardId: { type: DataTypes.UUID, allowNull: false },
    sequenceId: { type: DataTypes.UUID, allowNull: false },
    position: { type: DataTypes.INTEGER, allowNull: false },
    description: DataTypes.TEXT,
    shotNote: DataTypes.TEXT,
    sceneScriptId: DataTypes.UUID,
    sceneBlockId: DataTypes.TEXT,
    drawing: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "StoryboardFrame", tableName: "storyboard_frames" },
);
