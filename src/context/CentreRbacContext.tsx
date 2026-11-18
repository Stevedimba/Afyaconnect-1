import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  CentrePermissionCategory,
  CentreRoleDefinition,
  PermissionAction,
  ResolvedCentreRbacContext,
  Role,
} from '../types';
import { api } from '../services/api';
import { DEFAULT_CENTRE_ROLE_DEFINITIONS } from '../data/defaultCentreRbac';

interface CentreRbacContextValue {
  context: ResolvedCentreRbacContext | null;
  roleDefinitions: CentreRoleDefinition[];
  loading: boolean;
  error: string | null;
  can: (category: CentrePermissionCategory, action?: PermissionAction) => boolean;
  canViewClinicalNotes: boolean;
  isClinicalRole: boolean;
  refreshPermissions: () => Promise<void>;
}

const CentreRbacContext = createContext<CentreRbacContextValue | null>(null);

function buildFallbackPermissions(role: Role) {
  const mappedRole = role === 'admin' ? 'centre_admin' : role;
  const def = DEFAULT_CENTRE_ROLE_DEFINITIONS.find((d) => d.role_code === mappedRole);
  if (def) {
    return {
      permissions: def.default_permissions,
      isClinical: def.is_clinical_role,
      canViewClinical: ['assigned_clinical', 'clinical_governance'].includes(def.sensitive_data_clearance),
      displayName: def.display_name,
    };
  }
  return {
    permissions: [],
    isClinical: false,
    canViewClinical: false,
    displayName: String(role),
  };
}

export const CentreRbacProvider: React.FC<{
  facilityId: string;
  currentRole: Role;
  userId: string;
  children: React.ReactNode;
}> = ({ facilityId, currentRole, userId, children }) => {
  const [context, setContext] = useState<ResolvedCentreRbacContext | null>(null);
  const [roleDefinitions, setRoleDefinitions] = useState<CentreRoleDefinition[]>(
    DEFAULT_CENTRE_ROLE_DEFINITIONS
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshPermissions = useCallback(async () => {
    if (!facilityId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCentreMyPermissions(facilityId);
      setContext(res.context);
      if (Array.isArray(res.role_definitions) && res.role_definitions.length > 0) {
        setRoleDefinitions(res.role_definitions);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to resolve Centre RBAC permissions.');
      setContext(null);
    } finally {
      setLoading(false);
    }
  }, [facilityId, userId, currentRole]);

  useEffect(() => {
    refreshPermissions();
  }, [refreshPermissions]);

  const fallback = buildFallbackPermissions(currentRole);

  const can = useCallback(
    (category: CentrePermissionCategory, action: PermissionAction = 'READ'): boolean => {
      const perms = context ? context.permissions : fallback.permissions;
      const entry = perms.find((p) => p.category === category);
      if (!entry) return false;
      return entry.actions.includes(action);
    },
    [context, fallback.permissions]
  );

  const value: CentreRbacContextValue = {
    context,
    roleDefinitions,
    loading,
    error,
    can,
    canViewClinicalNotes: context ? context.can_view_clinical_notes : fallback.canViewClinical,
    isClinicalRole: context ? context.is_clinical_role : fallback.isClinical,
    refreshPermissions,
  };

  return <CentreRbacContext.Provider value={value}>{children}</CentreRbacContext.Provider>;
};

export function useCentreRbac(): CentreRbacContextValue {
  const ctx = useContext(CentreRbacContext);
  if (!ctx) {
    return {
      context: null,
      roleDefinitions: DEFAULT_CENTRE_ROLE_DEFINITIONS,
      loading: false,
      error: null,
      can: () => false,
      canViewClinicalNotes: false,
      isClinicalRole: false,
      refreshPermissions: async () => {},
    };
  }
  return ctx;
}
