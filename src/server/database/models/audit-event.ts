import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";
import { User } from "./user";

export class AuditEvent extends Model<InferAttributes<AuditEvent>, InferCreationAttributes<AuditEvent>> {
  declare id: CreationOptional<string>;
  declare organizationId: string | null;
  declare actorUserId: string | null;
  declare action: string;
  declare targetType: string | null;
  declare targetId: string | null;
  declare metadata: CreationOptional<Record<string, unknown>>;
  declare ip: string | null;
  declare createdAt: CreationOptional<Date>;
}

AuditEvent.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: DataTypes.UUID,
    actorUserId: DataTypes.UUID,
    action: { type: DataTypes.TEXT, allowNull: false },
    targetType: DataTypes.TEXT,
    targetId: DataTypes.TEXT,
    metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    ip: DataTypes.TEXT,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "AuditEvent", tableName: "audit_events", updatedAt: false },
);

AuditEvent.belongsTo(User, { foreignKey: "actorUserId", as: "actor" });
