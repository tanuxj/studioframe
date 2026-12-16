import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
} from "sequelize";
import { getSequelize } from "../connection";

export class PrivateCharacterNote extends Model<
  InferAttributes<PrivateCharacterNote>,
  InferCreationAttributes<PrivateCharacterNote>
> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare scriptId: string;
  declare userId: string;
  declare characterId: string;
  declare notes: Record<string, string>;
  declare version: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
PrivateCharacterNote.init(
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    scriptId: { type: DataTypes.UUID, allowNull: false },
    userId: { type: DataTypes.UUID, allowNull: false },
    characterId: { type: DataTypes.STRING(100), allowNull: false },
    notes: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize: getSequelize(),
    modelName: "PrivateCharacterNote",
    tableName: "private_character_notes",
  },
);
