import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";
import { User } from "./user";

export type ScriptKind = "screenplay" | "av" | "short_form" | "document";
export type RevisionKind = "initial" | "autosave" | "manual" | "conflict" | "restore" | "lock";

export class Script extends Model<InferAttributes<Script>, InferCreationAttributes<Script>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare kind: ScriptKind;
  declare title: string;
  declare content: unknown;
  declare version: CreationOptional<number>;
  declare lockedAt: CreationOptional<Date | null>;
  declare lockedBy: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Script.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    kind: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    content: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    lockedAt: DataTypes.DATE,
    lockedBy: DataTypes.UUID,
    createdBy: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Script", tableName: "scripts" },
);
Script.belongsTo(User, { foreignKey: "updatedBy", as: "updater" });

export class ScriptRevision extends Model<InferAttributes<ScriptRevision>, InferCreationAttributes<ScriptRevision>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare scriptId: string;
  declare version: number;
  declare kind: RevisionKind;
  declare label: CreationOptional<string | null>;
  declare title: string;
  declare content: unknown;
  declare savedBy: string | null;
  declare createdAt: CreationOptional<Date>;
}

ScriptRevision.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    scriptId: { type: DataTypes.UUID, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false },
    kind: { type: DataTypes.TEXT, allowNull: false },
    label: DataTypes.TEXT,
    title: { type: DataTypes.TEXT, allowNull: false },
    content: { type: DataTypes.JSONB, allowNull: false },
    savedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "ScriptRevision", tableName: "script_revisions", updatedAt: false },
);
ScriptRevision.belongsTo(User, { foreignKey: "savedBy", as: "author" });

export class CharacterNote extends Model<InferAttributes<CharacterNote>, InferCreationAttributes<CharacterNote>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare name: string;
  declare notes: string;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
CharacterNote.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.TEXT, allowNull: false },
    notes: { type: DataTypes.TEXT, allowNull: false },
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "CharacterNote", tableName: "character_notes" },
);
