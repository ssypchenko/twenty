import { type PermaventLogicFunctionActorContext } from './PermaventLogicFunctionActorContext';
import { type PermaventCategoryPerformanceContext } from './PermaventCategoryPerformanceContext';
import { type PermaventSalesScope } from './PermaventSalesScope';

export type LogicFunctionEvent<TBody = object> = {
  headers: Record<string, string | undefined>;
  queryStringParameters: Record<string, string | undefined>;
  pathParameters: Record<string, string | undefined>;
  body: TBody | null;
  rawBody?: string;
  isBase64Encoded: boolean;
  requestContext: {
    http: {
      method: string;
      path: string;
    };
  };
  // Populated for HTTP-route triggers with `isAuthRequired: true`. null
  // when the trigger fires without a user (cron, database events) or when
  // auth is disabled.
  userWorkspaceId: string | null;
  // Server-resolved scope for authenticated Permavent routes. Request fields cannot override it.
  permaventSalesScope?: PermaventSalesScope | null;
  // Server-resolved actor context for authenticated Permavent routes.
  permaventActorContext?: PermaventLogicFunctionActorContext | null;
  // Server-resolved, report-only category preferences for Sales Statistics.
  permaventCategoryPerformanceContext?: PermaventCategoryPerformanceContext;
};
