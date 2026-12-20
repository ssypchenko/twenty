import { Injectable } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';

import { isDelegatedApiKeyAuthContext } from 'src/engine/core-modules/auth/guards/is-delegated-api-key-auth-context.guard';
import { isUserAuthContext } from 'src/engine/core-modules/auth/guards/is-user-auth-context.guard';
import {
  PermaventSalesRepAssignmentService,
  type PermaventSalesRepCategoryPriorities,
} from 'src/engine/core-modules/permavent-sales-scope/assignments/permavent-sales-rep-assignment.service';
import { PERMAVENT_ROLE_UNIVERSAL_IDENTIFIERS } from 'src/engine/core-modules/permavent-sales-scope/constants/permavent-role-universal-identifiers.constant';
import { type PermaventSalesScopeContext } from 'src/engine/core-modules/permavent-sales-scope/context/permavent-sales-scope-context.type';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { WorkspaceCacheService } from 'src/engine/workspace-cache/services/workspace-cache.service';
import { ADMIN_ROLE_UNIVERSAL_IDENTIFIER } from 'src/engine/metadata-modules/role/constants/admin-role-universal-identifier.constant';

@Injectable()
export class PermaventSalesScopeContextFactory {
  private readonly contextByAuthContext = new WeakMap<
    WorkspaceAuthContext,
    Promise<PermaventSalesScopeContext>
  >();

  constructor(
    private readonly workspaceCacheService: WorkspaceCacheService,
    private readonly assignmentService: PermaventSalesRepAssignmentService,
  ) {}

  public async create(
    authContext: WorkspaceAuthContext,
  ): Promise<PermaventSalesScopeContext> {
    const cachedContext = this.contextByAuthContext.get(authContext);

    if (isDefined(cachedContext)) {
      return cachedContext;
    }

    const contextPromise = this.createContext(authContext).catch((error) => {
      this.contextByAuthContext.delete(authContext);

      throw error;
    });

    this.contextByAuthContext.set(authContext, contextPromise);

    return contextPromise;
  }

  public async resolveCategoryPerformancePriorities({
    authContext,
    expectedPrimarySalesRepCode,
  }: {
    authContext: WorkspaceAuthContext;
    expectedPrimarySalesRepCode: string;
  }): Promise<PermaventSalesRepCategoryPriorities> {
    const unavailable: PermaventSalesRepCategoryPriorities = {
      available: false,
      categoryCodes: [],
    };
    const context = await this.create(authContext);

    if (
      !context.isSupportedUserContext ||
      !context.isRestrictedSalesRep ||
      context.workspaceId === null ||
      context.workspaceMemberId === null ||
      context.primarySalesRepCode !== expectedPrimarySalesRepCode ||
      !context.allowedSalesRepCodes.includes(expectedPrimarySalesRepCode)
    ) {
      return unavailable;
    }

    return await this.assignmentService.findPrimarySalesRepCategoryPriorities({
      workspaceId: context.workspaceId,
      workspaceMemberId: context.workspaceMemberId,
      expectedPrimarySalesRepCode,
    });
  }

  private async createContext(
    authContext: WorkspaceAuthContext,
  ): Promise<PermaventSalesScopeContext> {
    const delegatedActor = isDelegatedApiKeyAuthContext(authContext)
      ? authContext.delegatedActor
      : undefined;
    const userContext = isUserAuthContext(authContext)
      ? authContext
      : delegatedActor;

    if (!userContext) {
      return {
        authContextType: authContext.type,
        workspaceId: null,
        workspaceMemberId: null,
        userEmail: null,
        roleUniversalIdentifier: null,
        isSalesManager: false,
        isRestrictedSalesRep: false,
        allowedSalesRepCodes: [],
        primarySalesRepCode: null,
        isSupportedUserContext: false,
      };
    }

    const { flatRoleMaps, userWorkspaceRoleMap } =
      await this.workspaceCacheService.getOrRecompute(
        authContext.workspace.id,
        ['flatRoleMaps', 'userWorkspaceRoleMap'],
      );
    const roleIds = delegatedActor
      ? delegatedActor.roleIds
      : (userWorkspaceRoleMap[userContext.userWorkspaceId] ?? []);
    const roleUniversalIdentifiers = roleIds
      .map((roleId) => flatRoleMaps.universalIdentifierById[roleId])
      .filter(isDefined);
    const hasCompleteRoleResolution =
      roleUniversalIdentifiers.length === roleIds.length;
    const isSalesManager =
      hasCompleteRoleResolution &&
      roleUniversalIdentifiers.some(
        (universalIdentifier) =>
          universalIdentifier === ADMIN_ROLE_UNIVERSAL_IDENTIFIER ||
          universalIdentifier ===
            PERMAVENT_ROLE_UNIVERSAL_IDENTIFIERS.salesManager,
      );
    const isRestrictedSalesRep =
      hasCompleteRoleResolution &&
      !isSalesManager &&
      roleUniversalIdentifiers.includes(
        PERMAVENT_ROLE_UNIVERSAL_IDENTIFIERS.salesRep,
      );
    const roleUniversalIdentifier = hasCompleteRoleResolution
      ? ((isSalesManager
          ? roleUniversalIdentifiers.find(
              (universalIdentifier) =>
                universalIdentifier === ADMIN_ROLE_UNIVERSAL_IDENTIFIER ||
                universalIdentifier ===
                  PERMAVENT_ROLE_UNIVERSAL_IDENTIFIERS.salesManager,
            )
          : undefined) ??
        (isRestrictedSalesRep
          ? PERMAVENT_ROLE_UNIVERSAL_IDENTIFIERS.salesRep
          : roleUniversalIdentifiers[0]))
      : undefined;
    const [allowedSalesRepCodes, primarySalesRepCode] = isRestrictedSalesRep
      ? await Promise.all([
          this.assignmentService.findAllowedSalesRepCodes({
            workspaceId: authContext.workspace.id,
            workspaceMemberId: userContext.workspaceMemberId,
          }),
          this.assignmentService.findPrimarySalesRepCode({
            workspaceId: authContext.workspace.id,
            workspaceMemberId: userContext.workspaceMemberId,
          }),
        ])
      : [[], null];

    return {
      authContextType: authContext.type,
      workspaceId: authContext.workspace.id,
      workspaceMemberId: userContext.workspaceMemberId,
      userEmail: userContext.user.email.trim().toLowerCase(),
      roleUniversalIdentifier: roleUniversalIdentifier ?? null,
      isSalesManager,
      isRestrictedSalesRep,
      allowedSalesRepCodes,
      primarySalesRepCode,
      isSupportedUserContext: true,
    };
  }
}
