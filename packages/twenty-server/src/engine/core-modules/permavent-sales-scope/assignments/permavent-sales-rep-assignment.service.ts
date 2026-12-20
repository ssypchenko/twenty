import { Injectable, Logger } from '@nestjs/common';

import { type ObjectLiteral } from 'typeorm';

import { normalisePermaventSalesRepCode } from 'src/engine/core-modules/permavent-sales-scope/assignments/normalise-permavent-sales-rep-code.util';
import { WorkspaceOrmManager } from 'src/engine/twenty-orm/workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';

const PERMAVENT_ASSIGNMENT_OBJECT_NAME = 'salesrepassignment';
const PERMAVENT_ASSIGNMENT_TIME_ZONE = 'Europe/London';

type FindSalesRepAssignmentsInput = {
  workspaceId: string;
  workspaceMemberId: string | null;
  at?: Date;
};

type PermaventSalesRepAssignmentRecord = ObjectLiteral & {
  assignmentId: string | null;
  erpSalesRepCode: string | null;
  isPrimary: boolean | null;
};

export type PermaventSalesRepCategoryPriorities = {
  available: boolean;
  categoryCodes: string[];
};

@Injectable()
export class PermaventSalesRepAssignmentService {
  private readonly logger = new Logger(PermaventSalesRepAssignmentService.name);

  constructor(private readonly workspaceOrmManager: WorkspaceOrmManager) {}

  public async findAllowedSalesRepCodes({
    workspaceId,
    workspaceMemberId,
    at = new Date(),
  }: FindSalesRepAssignmentsInput): Promise<string[]> {
    if (workspaceMemberId === null) {
      return [];
    }

    const assignments = await this.findActiveAssignments({
      workspaceId,
      workspaceMemberId,
      at,
    });
    const allowedSalesRepCodes = new Set<string>();

    for (const { erpSalesRepCode } of assignments) {
      if (erpSalesRepCode === null) {
        continue;
      }

      try {
        allowedSalesRepCodes.add(
          normalisePermaventSalesRepCode(erpSalesRepCode),
        );
      } catch {
        this.logger.warn('Ignored an invalid Sales Rep assignment code.');
      }
    }

    return [...allowedSalesRepCodes].sort();
  }

  public async findPrimarySalesRepCode({
    workspaceId,
    workspaceMemberId,
    at = new Date(),
  }: FindSalesRepAssignmentsInput): Promise<string | null> {
    if (workspaceMemberId === null) {
      return null;
    }

    try {
      const assignments = await this.findActiveAssignments({
        workspaceId,
        workspaceMemberId,
        at,
        isPrimary: true,
      });

      if (assignments.length !== 1) {
        if (assignments.length > 1) {
          this.logger.warn(
            'Ignored an ambiguous primary Sales Rep assignment.',
          );
        }

        return null;
      }

      const [assignment] = assignments;

      return assignment.erpSalesRepCode === null
        ? null
        : normalisePermaventSalesRepCode(assignment.erpSalesRepCode);
    } catch {
      this.logger.warn('Unable to resolve the primary Sales Rep assignment.');

      return null;
    }
  }

  public async findPrimarySalesRepCategoryPriorities({
    workspaceId,
    workspaceMemberId,
    expectedPrimarySalesRepCode,
    at = new Date(),
  }: FindSalesRepAssignmentsInput & {
    expectedPrimarySalesRepCode: string;
  }): Promise<PermaventSalesRepCategoryPriorities> {
    const unavailable: PermaventSalesRepCategoryPriorities = {
      available: false,
      categoryCodes: [],
    };

    if (workspaceMemberId === null) {
      return unavailable;
    }

    try {
      const queryInput = { workspaceId, workspaceMemberId, at };
      const initialAssignments = await this.findActiveAssignments({
        ...queryInput,
        isPrimary: true,
      });

      if (initialAssignments.length !== 1) {
        return unavailable;
      }

      const [initialAssignment] = initialAssignments;
      const initialSalesRepCode = normalisePermaventSalesRepCode(
        initialAssignment.erpSalesRepCode ?? '',
      );
      const expectedSalesRepCode = normalisePermaventSalesRepCode(
        expectedPrimarySalesRepCode,
      );

      if (
        !initialAssignment.assignmentId ||
        initialSalesRepCode !== expectedSalesRepCode
      ) {
        return unavailable;
      }

      const preferenceRows = await this.findPriorityCategoryCodesByAssignmentId(
        {
          ...queryInput,
          assignmentId: initialAssignment.assignmentId,
        },
      );

      if (
        preferenceRows.length !== 1 ||
        !Object.prototype.hasOwnProperty.call(
          preferenceRows[0],
          'priorityCategoryCodes',
        )
      ) {
        return unavailable;
      }

      const currentAssignments = await this.findActiveAssignments({
        ...queryInput,
        isPrimary: true,
      });

      if (
        currentAssignments.length !== 1 ||
        currentAssignments[0].assignmentId !== initialAssignment.assignmentId ||
        normalisePermaventSalesRepCode(
          currentAssignments[0].erpSalesRepCode ?? '',
        ) !== expectedSalesRepCode
      ) {
        return unavailable;
      }

      const rawCategoryCodes = preferenceRows[0].priorityCategoryCodes;

      if (rawCategoryCodes !== null && typeof rawCategoryCodes !== 'string') {
        return unavailable;
      }

      const categoryCodes = [
        ...new Set(
          (rawCategoryCodes ?? '')
            .split(',')
            .map((categoryCode) => categoryCode.trim().toUpperCase())
            .filter((categoryCode) => categoryCode.length > 0),
        ),
      ].sort();

      return { available: true, categoryCodes };
    } catch {
      this.logger.warn(
        'Unable to resolve optional Category Performance priority settings.',
      );

      return unavailable;
    }
  }

  private async findActiveAssignments({
    workspaceId,
    workspaceMemberId,
    at = new Date(),
    isPrimary,
  }: FindSalesRepAssignmentsInput & { isPrimary?: boolean }): Promise<
    PermaventSalesRepAssignmentRecord[]
  > {
    const businessDate = this.formatBusinessDate(at);

    return await this.workspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const assignmentRepository =
          await this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<PermaventSalesRepAssignmentRecord>(
            PERMAVENT_ASSIGNMENT_OBJECT_NAME,
          );
        const queryBuilder = assignmentRepository
          .createQueryBuilder('assignment')
          .select('assignment.erpsalesrepcode', 'erpSalesRepCode')
          .addSelect('assignment.id', 'assignmentId')
          .addSelect('assignment.isprimary', 'isPrimary')
          .where('assignment.salesRepId = :workspaceMemberId', {
            workspaceMemberId,
          })
          .andWhere('assignment.deletedAt IS NULL')
          .andWhere('assignment.isactive = true')
          .andWhere(
            '(assignment.validfrom IS NULL OR assignment.validfrom <= :businessDate)',
            { businessDate },
          )
          .andWhere(
            '(assignment.validto IS NULL OR assignment.validto > :businessDate)',
            { businessDate },
          );

        if (isPrimary) {
          queryBuilder.andWhere('assignment.isprimary = true');
        }

        return await queryBuilder
          .orderBy('assignment.erpsalesrepcode', 'ASC')
          .getRawMany<PermaventSalesRepAssignmentRecord>();
      },
      buildSystemAuthContext(workspaceId),
    );
  }

  private async findPriorityCategoryCodesByAssignmentId({
    workspaceId,
    workspaceMemberId,
    assignmentId,
    at,
  }: FindSalesRepAssignmentsInput & {
    assignmentId: string;
  }): Promise<Array<ObjectLiteral & { priorityCategoryCodes: string | null }>> {
    const businessDate = this.formatBusinessDate(at ?? new Date());

    return await this.workspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const assignmentRepository =
          await this.workspaceOrmManager.getRepositoryWithoutPermissionChecks<ObjectLiteral>(
            PERMAVENT_ASSIGNMENT_OBJECT_NAME,
          );

        return await assignmentRepository
          .createQueryBuilder('assignment')
          .select('assignment.priorityCategoryCodes', 'priorityCategoryCodes')
          .where('assignment.id = :assignmentId', { assignmentId })
          .andWhere('assignment.salesRepId = :workspaceMemberId', {
            workspaceMemberId,
          })
          .andWhere('assignment.deletedAt IS NULL')
          .andWhere('assignment.isactive = true')
          .andWhere('assignment.isprimary = true')
          .andWhere(
            '(assignment.validfrom IS NULL OR assignment.validfrom <= :businessDate)',
            { businessDate },
          )
          .andWhere(
            '(assignment.validto IS NULL OR assignment.validto > :businessDate)',
            { businessDate },
          )
          .getRawMany<
            ObjectLiteral & { priorityCategoryCodes: string | null }
          >();
      },
      buildSystemAuthContext(workspaceId),
    );
  }

  private formatBusinessDate(at: Date): string {
    const dateParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: PERMAVENT_ASSIGNMENT_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(at);
    const getPart = (type: Intl.DateTimeFormatPartTypes) =>
      dateParts.find((part) => part.type === type)?.value;

    return `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
  }
}
