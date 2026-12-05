import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export class UploadIntent extends Model<InferAttributes<UploadIntent>, InferCreationAttributes<UploadIntent>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare userId: string | null;
  declare purpose: string;
  declare objectKey: string;
  declare fileName: string;
  declare contentType: string;
  declare sizeBytes: number | string;
  declare status: CreationOptional<"pending" | "completed" | "expired">;
  declare expiresAt: Date;
  declare createdAt: CreationOptional<Date>;
}

UploadIntent.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    userId: DataTypes.UUID,
    purpose: { type: DataTypes.TEXT, allowNull: false },
    objectKey: { type: DataTypes.TEXT, allowNull: false, unique: true },
    fileName: { type: DataTypes.TEXT, allowNull: false },
    contentType: { type: DataTypes.TEXT, allowNull: false },
    sizeBytes: { type: DataTypes.BIGINT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "pending" },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "UploadIntent", tableName: "upload_intents", updatedAt: false },
);

export class MediaAsset extends Model<InferAttributes<MediaAsset>, InferCreationAttributes<MediaAsset>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare uploadedBy: string | null;
  declare purpose: string;
  declare objectKey: string;
  declare fileName: string;
  declare contentType: string;
  declare sizeBytes: number | string;
  declare createdAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

MediaAsset.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    uploadedBy: DataTypes.UUID,
    purpose: { type: DataTypes.TEXT, allowNull: false },
    objectKey: { type: DataTypes.TEXT, allowNull: false, unique: true },
    fileName: { type: DataTypes.TEXT, allowNull: false },
    contentType: { type: DataTypes.TEXT, allowNull: false },
    sizeBytes: { type: DataTypes.BIGINT, allowNull: false },
    createdAt: DataTypes.DATE,
    deletedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "MediaAsset", tableName: "media_assets", updatedAt: false },
);
