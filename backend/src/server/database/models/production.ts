import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

const stamps = () => ({ createdAt: DataTypes.DATE, updatedAt: DataTypes.DATE });
const uuid = () => ({ type: DataTypes.UUID, allowNull: false });

export class ProjectPerson extends Model<InferAttributes<ProjectPerson>, InferCreationAttributes<ProjectPerson>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare kind: "cast" | "crew";
  declare name: string;
  declare title: CreationOptional<string | null>;
  declare department: CreationOptional<string | null>;
  declare isHead: CreationOptional<boolean>;
  declare email: CreationOptional<string | null>;
  declare phone: CreationOptional<string | null>;
  declare emergencyContact: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare status: CreationOptional<string>;
  declare userId: CreationOptional<string | null>;
  declare elementId: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
ProjectPerson.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: uuid(),
    projectId: uuid(),
    kind: { type: DataTypes.TEXT, allowNull: false },
    name: { type: DataTypes.TEXT, allowNull: false },
    title: DataTypes.TEXT,
    department: DataTypes.TEXT,
    isHead: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    email: DataTypes.TEXT,
    phone: DataTypes.TEXT,
    emergencyContact: DataTypes.TEXT,
    notes: DataTypes.TEXT,
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "active" },
    userId: DataTypes.UUID,
    elementId: DataTypes.UUID,
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "ProjectPerson", tableName: "project_people" },
);

export class Location extends Model<InferAttributes<Location>, InferCreationAttributes<Location>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare name: string;
  declare address: CreationOptional<string | null>;
  declare kind: CreationOptional<string>;
  declare status: CreationOptional<string>;
  declare permitStatus: CreationOptional<string>;
  declare contactName: CreationOptional<string | null>;
  declare contactPhone: CreationOptional<string | null>;
  declare scenes: CreationOptional<string | null>;
  declare parkingNotes: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
Location.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: uuid(),
    projectId: uuid(),
    name: { type: DataTypes.TEXT, allowNull: false },
    address: DataTypes.TEXT,
    kind: { type: DataTypes.TEXT, allowNull: false, defaultValue: "practical" },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "scouting" },
    permitStatus: { type: DataTypes.TEXT, allowNull: false, defaultValue: "not_needed" },
    contactName: DataTypes.TEXT,
    contactPhone: DataTypes.TEXT,
    scenes: DataTypes.TEXT,
    parkingNotes: DataTypes.TEXT,
    notes: DataTypes.TEXT,
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "Location", tableName: "locations" },
);

export class ProjectFile extends Model<InferAttributes<ProjectFile>, InferCreationAttributes<ProjectFile>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare mediaAssetId: string;
  declare kind: "document" | "media";
  declare title: string;
  declare category: CreationOptional<string>;
  declare tags: CreationOptional<string[]>;
  declare visibility: CreationOptional<string>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
ProjectFile.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: uuid(),
    projectId: uuid(),
    mediaAssetId: uuid(),
    kind: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    category: { type: DataTypes.TEXT, allowNull: false, defaultValue: "other" },
    tags: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    visibility: { type: DataTypes.TEXT, allowNull: false, defaultValue: "team" },
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "ProjectFile", tableName: "project_files" },
);

export class FileShareLink extends Model<InferAttributes<FileShareLink>, InferCreationAttributes<FileShareLink>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare fileId: string;
  declare tokenHash: string;
  declare expiresAt: Date;
  declare revokedAt: CreationOptional<Date | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
}
FileShareLink.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: uuid(),
    fileId: uuid(),
    tokenHash: { type: DataTypes.TEXT, allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    revokedAt: DataTypes.DATE,
    createdBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "FileShareLink", tableName: "file_share_links", updatedAt: false },
);
