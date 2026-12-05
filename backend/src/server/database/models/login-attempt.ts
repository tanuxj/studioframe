import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export class LoginAttempt extends Model<InferAttributes<LoginAttempt>, InferCreationAttributes<LoginAttempt>> {
  declare id: CreationOptional<string>;
  declare email: string;
  declare ip: string | null;
  declare createdAt: CreationOptional<Date>;
}

LoginAttempt.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    email: { type: "CITEXT", allowNull: false },
    ip: DataTypes.TEXT,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "LoginAttempt", tableName: "login_attempts", updatedAt: false },
);
