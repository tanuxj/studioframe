import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

const uuid = () => ({ type: DataTypes.UUID, allowNull: false });

export class CallSheet extends Model<InferAttributes<CallSheet>, InferCreationAttributes<CallSheet>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare scheduleId: CreationOptional<string | null>;
  declare dayId: CreationOptional<string | null>;
  declare title: string;
  declare shootDate: CreationOptional<string | null>;
  declare dayNumber: CreationOptional<number | null>;
  declare generalCall: CreationOptional<string | null>;
  declare status: CreationOptional<string>;
  declare content: CreationOptional<Record<string, unknown>>;
  declare version: CreationOptional<number>;
  declare sourceSignature: CreationOptional<string | null>;
  declare wrapNotes: CreationOptional<string | null>;
  declare publishedAt: CreationOptional<Date | null>;
  declare publishedBy: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare updatedBy: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
CallSheet.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: uuid(),
    projectId: uuid(),
    scheduleId: DataTypes.UUID,
    dayId: DataTypes.UUID,
    title: { type: DataTypes.TEXT, allowNull: false },
    shootDate: DataTypes.DATEONLY,
    dayNumber: DataTypes.INTEGER,
    generalCall: DataTypes.TEXT,
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "draft" },
    content: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    sourceSignature: DataTypes.TEXT,
    wrapNotes: DataTypes.TEXT,
    publishedAt: DataTypes.DATE,
    publishedBy: DataTypes.UUID,
    createdBy: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "CallSheet", tableName: "call_sheets" },
);

export class CallSheetVersion extends Model<InferAttributes<CallSheetVersion>, InferCreationAttributes<CallSheetVersion>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare callSheetId: string;
  declare version: number;
  declare note: CreationOptional<string | null>;
  declare snapshot: unknown;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
}
CallSheetVersion.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: uuid(),
    callSheetId: uuid(),
    version: { type: DataTypes.INTEGER, allowNull: false },
    note: DataTypes.TEXT,
    snapshot: { type: DataTypes.JSONB, allowNull: false },
    createdBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "CallSheetVersion", tableName: "call_sheet_versions", updatedAt: false },
);

export class CallSheetRecipient extends Model<InferAttributes<CallSheetRecipient>, InferCreationAttributes<CallSheetRecipient>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare callSheetId: string;
  declare personId: string;
  declare userId: CreationOptional<string | null>;
  declare status: CreationOptional<string>;
  declare tokenHash: CreationOptional<string | null>;
  declare sentAt: CreationOptional<Date>;
  declare viewedAt: CreationOptional<Date | null>;
  declare acknowledgedAt: CreationOptional<Date | null>;
  declare sentVersion: number;
  declare createdAt: CreationOptional<Date>;
}
CallSheetRecipient.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: uuid(),
    callSheetId: uuid(),
    personId: uuid(),
    userId: DataTypes.UUID,
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "sent" },
    tokenHash: DataTypes.TEXT,
    sentAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    viewedAt: DataTypes.DATE,
    acknowledgedAt: DataTypes.DATE,
    sentVersion: { type: DataTypes.INTEGER, allowNull: false },
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "CallSheetRecipient", tableName: "call_sheet_recipients", updatedAt: false },
);

export class CallSheetProgress extends Model<InferAttributes<CallSheetProgress>, InferCreationAttributes<CallSheetProgress>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare callSheetId: string;
  declare sceneBlockId: string;
  declare status: CreationOptional<string>;
  declare note: CreationOptional<string | null>;
  declare updatedBy: CreationOptional<string | null>;
  declare updatedAt: CreationOptional<Date>;
}
CallSheetProgress.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: uuid(),
    callSheetId: uuid(),
    sceneBlockId: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "pending" },
    note: DataTypes.TEXT,
    updatedBy: DataTypes.UUID,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "CallSheetProgress", tableName: "call_sheet_progress", createdAt: false },
);
