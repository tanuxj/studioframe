import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export class ShotList extends Model<InferAttributes<ShotList>, InferCreationAttributes<ShotList>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare title: string;
  declare createdBy: string | null;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

ShotList.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    createdBy: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "ShotList", tableName: "shot_lists" },
);

export class Shot extends Model<InferAttributes<Shot>, InferCreationAttributes<Shot>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare shotListId: string;
  declare position: number;
  declare shotNumber: CreationOptional<string | null>;
  declare description: CreationOptional<string | null>;
  declare shotSize: CreationOptional<string | null>;
  declare cameraAngle: CreationOptional<string | null>;
  declare cameraMovement: CreationOptional<string | null>;
  declare lens: CreationOptional<string | null>;
  declare cameraSetup: CreationOptional<string | null>;
  declare framing: CreationOptional<string | null>;
  declare durationSeconds: CreationOptional<number | null>;
  declare equipment: CreationOptional<string | null>;
  declare lightingNotes: CreationOptional<string | null>;
  declare audioNotes: CreationOptional<string | null>;
  declare departmentNotes: CreationOptional<string | null>;
  declare priority: CreationOptional<string>;
  declare status: CreationOptional<string>;
  declare shootingDay: CreationOptional<number | null>;
  declare sceneScriptId: CreationOptional<string | null>;
  declare sceneBlockId: CreationOptional<string | null>;
  declare frameId: CreationOptional<string | null>;
  declare floorPlanId: CreationOptional<string | null>;
  declare updatedBy: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

// A fresh definition per column: Sequelize writes the column name into each one it is given.
const text = () => ({ type: DataTypes.TEXT, allowNull: true });
Shot.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    shotListId: { type: DataTypes.UUID, allowNull: false },
    position: { type: DataTypes.INTEGER, allowNull: false },
    shotNumber: DataTypes.TEXT,
    description: text(),
    shotSize: text(),
    cameraAngle: text(),
    cameraMovement: text(),
    lens: text(),
    cameraSetup: text(),
    framing: text(),
    durationSeconds: DataTypes.INTEGER,
    equipment: text(),
    lightingNotes: text(),
    audioNotes: text(),
    departmentNotes: text(),
    priority: { type: DataTypes.TEXT, allowNull: false, defaultValue: "normal" },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "planned" },
    shootingDay: DataTypes.INTEGER,
    sceneScriptId: DataTypes.UUID,
    sceneBlockId: DataTypes.TEXT,
    frameId: DataTypes.UUID,
    floorPlanId: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Shot", tableName: "shots" },
);
