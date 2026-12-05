import { get, send } from "./http";
import type { AuditView, InvitationView, MemberView, OrganizationView } from "@/modules/organizations/service";

export const createOrganization = (input: unknown) => send<OrganizationView>("POST", "/organizations", input);
export const switchOrganization = (organizationId: string) => send<OrganizationView>("PUT", "/organizations/active", { organizationId });
export const getOrganization = () => get<OrganizationView>("/organization");
export const updateOrganization = (input: unknown) => send<OrganizationView>("PATCH", "/organization", input);
export const listMembers = () => get<MemberView[]>("/organization/members");
export const changeMemberRole = (memberId: string, input: unknown) => send<void>("PATCH", `/organization/members/${memberId}`, input);
export const removeMember = (memberId: string) => send<void>("DELETE", `/organization/members/${memberId}`);
export const listInvitations = () => get<InvitationView[]>("/organization/invitations");
export const inviteMember = (input: unknown) => send<void>("POST", "/organization/invitations", input);
export const revokeInvitation = (invitationId: string) => send<void>("DELETE", `/organization/invitations/${invitationId}`);
export const leaveOrganization = () => send<void>("POST", "/organization/leave");
export const listAudit = (page = 1) => get<{ events: AuditView[]; hasMore: boolean }>(`/organization/activity?page=${page}`);
export const previewInvitation = (token: string) => get<{ organizationName: string; role: string; email: string } | null>(`/invitations/preview?token=${encodeURIComponent(token)}`);
export const acceptInvitation = (token: string) => send<{ organizationId: string }>("POST", "/invitations/accept", { token });
