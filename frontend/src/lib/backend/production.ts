import { get } from "./http";
import type { PersonView, DepartmentView, CastElementOption, Member } from "@/modules/people/service";
import type { LocationView } from "@/modules/locations/service";
import type { FileView } from "@/modules/files/service";
import type { TaskView, MyTaskView } from "@/modules/tasks/service";

export const listPeople = (projectId: string) => get<{ people: PersonView[]; canEdit: boolean }>(`/projects/${projectId}/people`);
export const peopleOptions = (projectId: string) => get<{ elements: CastElementOption[]; members: Member[] }>(`/projects/${projectId}/people/options`);
export const listDepartments = (projectId: string) => get<DepartmentView[]>(`/projects/${projectId}/departments`);
export const listContacts = () => get<(PersonView & { projectId: string; projectTitle: string })[]>(`/contacts`);
export const listLocations = (projectId: string) => get<{ locations: LocationView[]; canEdit: boolean }>(`/projects/${projectId}/locations`);
export const listFiles = (projectId: string, kind: "document" | "media") => get<{ files: FileView[]; canUpload: boolean }>(`/projects/${projectId}/files?kind=${kind}`);
export const listLibrary = (kind?: "document" | "media") => get<FileView[]>(`/library${kind ? `?kind=${kind}` : ""}`);
export const listProjectTasks = (projectId: string) => get<{ tasks: TaskView[]; canCreate: boolean }>(`/projects/${projectId}/tasks`);
export const listMyTasks = () => get<MyTaskView[]>(`/tasks/mine`);
export const listAssignable = () => get<{ userId: string; name: string; role: string }[]>(`/assignable`);
