import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

const uuid = () => ({ type: DataTypes.UUID, allowNull: false });
const pk = () => ({ type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 });
const stamps = () => ({ createdAt: DataTypes.DATE, updatedAt: DataTypes.DATE });

export class ProjectBudget extends Model<InferAttributes<ProjectBudget>, InferCreationAttributes<ProjectBudget>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare currency: CreationOptional<string>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
ProjectBudget.init(
  { id: pk(), organizationId: uuid(), projectId: uuid(), currency: { type: DataTypes.TEXT, allowNull: false, defaultValue: "USD" }, ...stamps() },
  { sequelize: getSequelize(), modelName: "ProjectBudget", tableName: "project_budgets" },
);

export class BudgetCategory extends Model<InferAttributes<BudgetCategory>, InferCreationAttributes<BudgetCategory>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare name: string;
  declare department: CreationOptional<string | null>;
  declare plannedCents: CreationOptional<number | string>;
  declare notes: CreationOptional<string | null>;
  declare position: CreationOptional<number>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
BudgetCategory.init(
  {
    id: pk(),
    organizationId: uuid(),
    projectId: uuid(),
    name: { type: DataTypes.TEXT, allowNull: false },
    department: DataTypes.TEXT,
    plannedCents: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    notes: DataTypes.TEXT,
    position: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "BudgetCategory", tableName: "budget_categories" },
);

export class BudgetExpense extends Model<InferAttributes<BudgetExpense>, InferCreationAttributes<BudgetExpense>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare categoryId: string;
  declare vendor: CreationOptional<string | null>;
  declare description: string;
  declare amountCents: number | string;
  declare spentOn: string;
  declare notes: CreationOptional<string | null>;
  declare receiptAssetId: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
BudgetExpense.init(
  {
    id: pk(),
    organizationId: uuid(),
    projectId: uuid(),
    categoryId: uuid(),
    vendor: DataTypes.TEXT,
    description: { type: DataTypes.TEXT, allowNull: false },
    amountCents: { type: DataTypes.BIGINT, allowNull: false },
    spentOn: { type: DataTypes.DATEONLY, allowNull: false },
    notes: DataTypes.TEXT,
    receiptAssetId: DataTypes.UUID,
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "BudgetExpense", tableName: "budget_expenses" },
);

export class PostItem extends Model<InferAttributes<PostItem>, InferCreationAttributes<PostItem>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare kind: string;
  declare title: string;
  declare description: CreationOptional<string | null>;
  declare spec: CreationOptional<string | null>;
  declare status: CreationOptional<string>;
  declare department: CreationOptional<string | null>;
  declare assigneePersonId: CreationOptional<string | null>;
  declare dueDate: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
PostItem.init(
  {
    id: pk(),
    organizationId: uuid(),
    projectId: uuid(),
    kind: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    description: DataTypes.TEXT,
    spec: DataTypes.TEXT,
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "todo" },
    department: DataTypes.TEXT,
    assigneePersonId: DataTypes.UUID,
    dueDate: DataTypes.DATEONLY,
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "PostItem", tableName: "post_items" },
);

export class PostVersion extends Model<InferAttributes<PostVersion>, InferCreationAttributes<PostVersion>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare itemId: string;
  declare version: number;
  declare label: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare mediaAssetId: CreationOptional<string | null>;
  declare durationMs: CreationOptional<number | null>;
  declare decision: CreationOptional<string>;
  declare decidedBy: CreationOptional<string | null>;
  declare decidedAt: CreationOptional<Date | null>;
  declare decisionNote: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
}
PostVersion.init(
  {
    id: pk(),
    organizationId: uuid(),
    itemId: uuid(),
    version: { type: DataTypes.INTEGER, allowNull: false },
    label: DataTypes.TEXT,
    notes: DataTypes.TEXT,
    mediaAssetId: DataTypes.UUID,
    durationMs: DataTypes.INTEGER,
    decision: { type: DataTypes.TEXT, allowNull: false, defaultValue: "pending" },
    decidedBy: DataTypes.UUID,
    decidedAt: DataTypes.DATE,
    decisionNote: DataTypes.TEXT,
    createdBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "PostVersion", tableName: "post_versions", updatedAt: false },
);

export class PostComment extends Model<InferAttributes<PostComment>, InferCreationAttributes<PostComment>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare versionId: string;
  declare body: string;
  declare timecodeMs: CreationOptional<number | null>;
  declare resolved: CreationOptional<boolean>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
PostComment.init(
  {
    id: pk(),
    organizationId: uuid(),
    versionId: uuid(),
    body: { type: DataTypes.TEXT, allowNull: false },
    timecodeMs: DataTypes.INTEGER,
    resolved: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "PostComment", tableName: "post_comments" },
);
