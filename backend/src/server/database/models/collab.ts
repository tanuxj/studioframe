import { DataTypes, Model, type CreationOptional, type InferAttributes, type InferCreationAttributes } from "sequelize";
import { getSequelize } from "../connection";

export class Comment extends Model<InferAttributes<Comment>, InferCreationAttributes<Comment>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare scriptId: string;
  declare anchorId: string | null;
  declare groupId: string | null;
  declare excerpt: string | null;
  declare parentId: string | null;
  declare body: string;
  declare mentions: CreationOptional<string[]>;
  declare resolvedAt: CreationOptional<Date | null>;
  declare resolvedBy: CreationOptional<string | null>;
  declare editedAt: CreationOptional<Date | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
Comment.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    scriptId: { type: DataTypes.UUID, allowNull: false },
    anchorId: DataTypes.TEXT,
    groupId: DataTypes.TEXT,
    excerpt: DataTypes.TEXT,
    parentId: DataTypes.UUID,
    body: { type: DataTypes.TEXT, allowNull: false },
    mentions: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    resolvedAt: DataTypes.DATE,
    resolvedBy: DataTypes.UUID,
    editedAt: DataTypes.DATE,
    createdBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Comment", tableName: "comments" },
);

export class Task extends Model<InferAttributes<Task>, InferCreationAttributes<Task>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare projectId: string;
  declare scriptId: string | null;
  declare anchorId: string | null;
  declare groupId: string | null;
  declare excerpt: string | null;
  declare title: string;
  declare description: CreationOptional<string | null>;
  declare status: CreationOptional<string>;
  declare priority: CreationOptional<string>;
  declare department: CreationOptional<string | null>;
  declare dueDate: CreationOptional<string | null>;
  declare completedAt: CreationOptional<Date | null>;
  declare completedBy: CreationOptional<string | null>;
  declare createdBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
Task.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    projectId: { type: DataTypes.UUID, allowNull: false },
    scriptId: DataTypes.UUID,
    anchorId: DataTypes.TEXT,
    groupId: DataTypes.TEXT,
    excerpt: DataTypes.TEXT,
    title: { type: DataTypes.TEXT, allowNull: false },
    description: DataTypes.TEXT,
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "todo" },
    priority: { type: DataTypes.TEXT, allowNull: false, defaultValue: "normal" },
    department: DataTypes.TEXT,
    dueDate: DataTypes.DATEONLY,
    completedAt: DataTypes.DATE,
    completedBy: DataTypes.UUID,
    createdBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Task", tableName: "tasks" },
);

export class TaskAssignee extends Model<InferAttributes<TaskAssignee>, InferCreationAttributes<TaskAssignee>> {
  declare taskId: string;
  declare userId: string;
  declare organizationId: string;
  declare assignedBy: string | null;
  declare createdAt: CreationOptional<Date>;
}
TaskAssignee.init(
  {
    taskId: { type: DataTypes.UUID, primaryKey: true },
    userId: { type: DataTypes.UUID, primaryKey: true },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    assignedBy: DataTypes.UUID,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "TaskAssignee", tableName: "task_assignees", updatedAt: false },
);
Task.hasMany(TaskAssignee, { foreignKey: "taskId", as: "assignees" });

export class Notification extends Model<InferAttributes<Notification>, InferCreationAttributes<Notification>> {
  declare id: CreationOptional<string>;
  declare organizationId: string;
  declare userId: string;
  declare kind: string;
  declare title: string;
  declare body: CreationOptional<string | null>;
  declare link: CreationOptional<string | null>;
  declare actorId: CreationOptional<string | null>;
  declare readAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
}
Notification.init(
  {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    organizationId: { type: DataTypes.UUID, allowNull: false },
    userId: { type: DataTypes.UUID, allowNull: false },
    kind: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    body: DataTypes.TEXT,
    link: DataTypes.TEXT,
    actorId: DataTypes.UUID,
    readAt: DataTypes.DATE,
    createdAt: DataTypes.DATE,
  },
  { sequelize: getSequelize(), modelName: "Notification", tableName: "notifications", updatedAt: false },
);
