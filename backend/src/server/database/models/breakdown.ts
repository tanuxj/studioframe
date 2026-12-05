import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export class BreakdownElement extends Model<InferAttributes<BreakdownElement>, InferCreationAttributes<BreakdownElement>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare category: string;
  declare name: string;
  declare nameKey: string;
  declare department: string;
  declare status: CreationOptional<string>;
  declare notes: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

BreakdownElement.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    category: { type: DataTypes.TEXT, allowNull: false },
    name: { type: DataTypes.TEXT, allowNull: false },
    nameKey: { type: DataTypes.TEXT, allowNull: false },
    department: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "needed" },
    notes: DataTypes.TEXT,
    createdBy: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "BreakdownElement", tableName: "breakdown_elements" },
);

export class BreakdownItem extends Model<InferAttributes<BreakdownItem>, InferCreationAttributes<BreakdownItem>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare scriptId: string;
  declare sceneBlockId: string;
  declare sceneHeading: string;
  declare elementId: string;
  declare quantity: CreationOptional<number>;
  declare notes: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

BreakdownItem.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    scriptId: { type: DataTypes.UUID, allowNull: false },
    sceneBlockId: { type: DataTypes.TEXT, allowNull: false },
    sceneHeading: { type: DataTypes.TEXT, allowNull: false },
    elementId: { type: DataTypes.UUID, allowNull: false },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    notes: DataTypes.TEXT,
    createdBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "BreakdownItem", tableName: "breakdown_items" },
);
BreakdownItem.belongsTo(BreakdownElement, { foreignKey: "elementId", as: "element" });
BreakdownElement.hasMany(BreakdownItem, { foreignKey: "elementId", as: "items" });

export class BreakdownScene extends Model<InferAttributes<BreakdownScene>, InferCreationAttributes<BreakdownScene>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare scriptId: string;
  declare sceneBlockId: string;
  declare status: CreationOptional<string>;
  declare notes: CreationOptional<string | null>;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

BreakdownScene.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    scriptId: { type: DataTypes.UUID, allowNull: false },
    sceneBlockId: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "not_started" },
    notes: DataTypes.TEXT,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "BreakdownScene", tableName: "breakdown_scenes" },
);
