import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";
import { User } from "./user";

export class Session extends Model<InferAttributes<Session>, InferCreationAttributes<Session>> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare tokenHash: string;
  declare userAgent: string | null;
  declare ip: string | null;
  declare expiresAt: Date;
  declare lastSeenAt: CreationOptional<Date>;
  declare revokedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Session.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    userId: { type: DataTypes.UUID, allowNull: false },
    tokenHash: { type: DataTypes.TEXT, allowNull: false, unique: true },
    userAgent: DataTypes.TEXT,
    ip: DataTypes.TEXT,
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    lastSeenAt: DataTypes.DATE,
    revokedAt: DataTypes.DATE,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Session", tableName: "sessions" },
);

Session.belongsTo(User, { foreignKey: "userId", as: "user" });
User.hasMany(Session, { foreignKey: "userId", as: "sessions", onDelete: "CASCADE" });
