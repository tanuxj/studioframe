import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

const text = () => ({ type: DataTypes.TEXT, allowNull: true });
const stamps = () => ({ createdAt: DataTypes.DATE, updatedAt: DataTypes.DATE });

export class Schedule extends Model<InferAttributes<Schedule>, InferCreationAttributes<Schedule>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare title: string;
  declare scriptId: string | null;
  declare createdBy: string | null;
  declare updatedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
Schedule.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    scriptId: DataTypes.UUID,
    createdBy: DataTypes.UUID,
    updatedBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "Schedule", tableName: "schedules" },
);

export class ScheduleDay extends Model<InferAttributes<ScheduleDay>, InferCreationAttributes<ScheduleDay>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare scheduleId: string;
  declare position: number;
  declare dayDate: CreationOptional<string | null>;
  declare kind: CreationOptional<string>;
  declare title: CreationOptional<string | null>;
  declare callTime: CreationOptional<string | null>;
  declare notes: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
ScheduleDay.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    scheduleId: { type: DataTypes.UUID, allowNull: false },
    position: { type: DataTypes.INTEGER, allowNull: false },
    dayDate: { type: DataTypes.DATEONLY, allowNull: true },
    kind: { type: DataTypes.TEXT, allowNull: false, defaultValue: "shoot" },
    title: text(),
    callTime: text(),
    notes: text(),
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "ScheduleDay", tableName: "schedule_days" },
);

export class ScheduleStrip extends Model<InferAttributes<ScheduleStrip>, InferCreationAttributes<ScheduleStrip>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare scheduleId: string;
  declare dayId: string;
  declare position: number;
  declare kind: string;
  declare sceneBlockId: CreationOptional<string | null>;
  declare label: CreationOptional<string | null>;
  declare minutes: CreationOptional<number | null>;
  declare notes: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
ScheduleStrip.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    scheduleId: { type: DataTypes.UUID, allowNull: false },
    dayId: { type: DataTypes.UUID, allowNull: false },
    position: { type: DataTypes.INTEGER, allowNull: false },
    kind: { type: DataTypes.TEXT, allowNull: false },
    sceneBlockId: text(),
    label: text(),
    minutes: DataTypes.INTEGER,
    notes: text(),
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "ScheduleStrip", tableName: "schedule_strips" },
);

export class ScheduleUnavailability extends Model<InferAttributes<ScheduleUnavailability>, InferCreationAttributes<ScheduleUnavailability>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare elementId: string;
  declare dateFrom: string;
  declare dateTo: string;
  declare note: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
ScheduleUnavailability.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    elementId: { type: DataTypes.UUID, allowNull: false },
    dateFrom: { type: DataTypes.DATEONLY, allowNull: false },
    dateTo: { type: DataTypes.DATEONLY, allowNull: false },
    note: text(),
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "ScheduleUnavailability", tableName: "schedule_unavailability" },
);

export class ScheduleVersion extends Model<InferAttributes<ScheduleVersion>, InferCreationAttributes<ScheduleVersion>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare scheduleId: string;
  declare label: string;
  declare snapshot: unknown;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
}
ScheduleVersion.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    scheduleId: { type: DataTypes.UUID, allowNull: false },
    label: { type: DataTypes.TEXT, allowNull: false },
    snapshot: { type: DataTypes.JSONB, allowNull: false },
    createdBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "ScheduleVersion", tableName: "schedule_versions", updatedAt: false },
);

export class ScheduleResourceUnavailability extends Model<InferAttributes<ScheduleResourceUnavailability>, InferCreationAttributes<ScheduleResourceUnavailability>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare kind: "crew" | "location";
  declare personId: CreationOptional<string | null>;
  declare locationId: CreationOptional<string | null>;
  declare dateFrom: string;
  declare dateTo: string;
  declare note: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
ScheduleResourceUnavailability.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    kind: { type: DataTypes.TEXT, allowNull: false },
    personId: DataTypes.UUID,
    locationId: DataTypes.UUID,
    dateFrom: { type: DataTypes.DATEONLY, allowNull: false },
    dateTo: { type: DataTypes.DATEONLY, allowNull: false },
    note: text(),
    createdBy: DataTypes.UUID,
    ...stamps(),
  },
  { sequelize: getSequelize(), modelName: "ScheduleResourceUnavailability", tableName: "schedule_resource_unavailability" },
);
