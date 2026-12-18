export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  LAB_OWNER = 'LAB_OWNER',
  CEO_DIRECTOR = 'CEO_DIRECTOR',
  LAB_MANAGER = 'LAB_MANAGER',
  QUALITY_MANAGER = 'QUALITY_MANAGER',
  SENIOR_SCIENTIST = 'SENIOR_SCIENTIST',
  LAB_SCIENTIST = 'LAB_SCIENTIST',
  SAMPLE_RECEPTION = 'SAMPLE_RECEPTION',
  TECHNICIAN = 'TECHNICIAN',
  FINANCE_OFFICER = 'FINANCE_OFFICER',
  CLIENT = 'CLIENT',
  AUDITOR = 'AUDITOR',
  RESEARCHER = 'RESEARCHER',
}

export type Permission =
  | 'platform:manage_tenants'
  | 'platform:view_analytics'
  | 'tenant:manage_settings'
  | 'tenant:manage_staff'
  | 'sample:register'
  | 'sample:accept_reject'
  | 'sample:view'
  | 'sample:update_custody'
  | 'sample:delete'
  | 'test:catalogue_manage'
  | 'test:allocate'
  | 'test:enter_results'
  | 'test:technical_review'
  | 'test:final_approve'
  | 'report:generate_draft'
  | 'report:release'
  | 'report:amend'
  | 'report:view_client'
  | 'equipment:manage'
  | 'equipment:calibrate'
  | 'inventory:manage'
  | 'qms:manage_documents'
  | 'qms:manage_ncr_capa'
  | 'qms:manage_audits'
  | 'qms:view'
  | 'finance:manage_invoices'
  | 'finance:record_payments'
  | 'finance:view_reports'
  | 'ceo:view_dashboard'
  | 'ai:use_assistant'
  | 'ai:use_voice'
  | 'ai:approve_interpretation'
  | 'biotech:manage_experiments'
  | 'client:submit_requests';

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  [UserRole.SUPER_ADMIN]: [
    'platform:manage_tenants',
    'platform:view_analytics',
    'tenant:manage_settings',
    'tenant:manage_staff',
    'sample:register',
    'sample:accept_reject',
    'sample:view',
    'sample:update_custody',
    'sample:delete',
    'test:catalogue_manage',
    'test:allocate',
    'test:enter_results',
    'test:technical_review',
    'test:final_approve',
    'report:generate_draft',
    'report:release',
    'report:amend',
    'report:view_client',
    'equipment:manage',
    'equipment:calibrate',
    'inventory:manage',
    'qms:manage_documents',
    'qms:manage_ncr_capa',
    'qms:manage_audits',
    'qms:view',
    'finance:manage_invoices',
    'finance:record_payments',
    'finance:view_reports',
    'ceo:view_dashboard',
    'ai:use_assistant',
    'ai:use_voice',
    'ai:approve_interpretation',
    'biotech:manage_experiments',
    'client:submit_requests',
  ],
  [UserRole.LAB_OWNER]: [
    'tenant:manage_settings',
    'tenant:manage_staff',
    'sample:register',
    'sample:accept_reject',
    'sample:view',
    'sample:update_custody',
    'sample:delete',
    'test:catalogue_manage',
    'test:allocate',
    'test:enter_results',
    'test:technical_review',
    'test:final_approve',
    'report:generate_draft',
    'report:release',
    'report:amend',
    'equipment:manage',
    'equipment:calibrate',
    'inventory:manage',
    'qms:manage_documents',
    'qms:manage_ncr_capa',
    'qms:manage_audits',
    'qms:view',
    'finance:manage_invoices',
    'finance:record_payments',
    'finance:view_reports',
    'ceo:view_dashboard',
    'ai:use_assistant',
    'ai:use_voice',
    'ai:approve_interpretation',
    'biotech:manage_experiments',
  ],
  [UserRole.CEO_DIRECTOR]: [
    'tenant:manage_settings',
    'sample:view',
    'report:release',
    'qms:view',
    'finance:view_reports',
    'ceo:view_dashboard',
    'ai:use_assistant',
    'ai:use_voice',
  ],
  [UserRole.LAB_MANAGER]: [
    'tenant:manage_staff',
    'sample:register',
    'sample:accept_reject',
    'sample:view',
    'sample:update_custody',
    'test:catalogue_manage',
    'test:allocate',
    'test:enter_results',
    'test:technical_review',
    'test:final_approve',
    'report:generate_draft',
    'report:release',
    'report:amend',
    'equipment:manage',
    'equipment:calibrate',
    'inventory:manage',
    'qms:manage_documents',
    'qms:manage_ncr_capa',
    'qms:view',
    'finance:view_reports',
    'ceo:view_dashboard',
    'ai:use_assistant',
    'ai:use_voice',
    'ai:approve_interpretation',
  ],
  [UserRole.QUALITY_MANAGER]: [
    'sample:view',
    'test:technical_review',
    'report:generate_draft',
    'equipment:manage',
    'equipment:calibrate',
    'qms:manage_documents',
    'qms:manage_ncr_capa',
    'qms:manage_audits',
    'qms:view',
    'ai:use_assistant',
    'ai:use_voice',
  ],
  [UserRole.SENIOR_SCIENTIST]: [
    'sample:register',
    'sample:accept_reject',
    'sample:view',
    'sample:update_custody',
    'test:allocate',
    'test:enter_results',
    'test:technical_review',
    'test:final_approve',
    'report:generate_draft',
    'report:release',
    'report:amend',
    'equipment:calibrate',
    'qms:manage_ncr_capa',
    'qms:view',
    'ai:use_assistant',
    'ai:use_voice',
    'ai:approve_interpretation',
    'biotech:manage_experiments',
  ],
  [UserRole.LAB_SCIENTIST]: [
    'sample:register',
    'sample:view',
    'sample:update_custody',
    'test:enter_results',
    'test:technical_review',
    'report:generate_draft',
    'equipment:calibrate',
    'qms:view',
    'ai:use_assistant',
    'ai:use_voice',
  ],
  [UserRole.SAMPLE_RECEPTION]: [
    'sample:register',
    'sample:accept_reject',
    'sample:view',
    'sample:update_custody',
    'ai:use_assistant',
    'ai:use_voice',
  ],
  [UserRole.TECHNICIAN]: [
    'sample:view',
    'sample:update_custody',
    'test:enter_results',
    'equipment:calibrate',
    'inventory:manage',
    'ai:use_assistant',
    'ai:use_voice',
  ],
  [UserRole.FINANCE_OFFICER]: [
    'sample:view',
    'finance:manage_invoices',
    'finance:record_payments',
    'finance:view_reports',
    'ai:use_assistant',
    'ai:use_voice',
  ],
  [UserRole.CLIENT]: [
    'sample:view',
    'report:view_client',
    'client:submit_requests',
    'ai:use_assistant',
    'ai:use_voice',
  ],
  [UserRole.AUDITOR]: [
    'sample:view',
    'qms:view',
    'qms:manage_audits',
    'ai:use_assistant',
  ],
  [UserRole.RESEARCHER]: [
    'sample:register',
    'sample:view',
    'test:enter_results',
    'report:generate_draft',
    'biotech:manage_experiments',
    'ai:use_assistant',
    'ai:use_voice',
  ],
};

export const HIGH_RISK_VOICE_ACTIONS = [
  'test:final_approve',
  'report:release',
  'report:amend',
  'sample:delete',
  'finance:record_payments',
  'finance:manage_invoices',
] as const;

export function roleHasPermission(role: string, permission: Permission): boolean {
  const r = role as UserRole;
  const perms = ROLE_PERMISSIONS[r];
  if (!perms) return false;
  return perms.includes(permission);
}
