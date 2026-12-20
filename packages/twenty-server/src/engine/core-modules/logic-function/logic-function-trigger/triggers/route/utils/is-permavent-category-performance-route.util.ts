const SALES_STATISTICS_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER =
  '1a4bf1dd-a232-49e9-8080-c4983c1b42f8';

export const isPermaventCategoryPerformanceRoute = (logicFunction: {
  universalIdentifier: string;
  httpRouteTriggerSettings?: {
    path: string;
    httpMethod: string;
    isAuthRequired: boolean;
  } | null;
}): boolean =>
  logicFunction.universalIdentifier ===
    SALES_STATISTICS_LOGIC_FUNCTION_UNIVERSAL_IDENTIFIER &&
  logicFunction.httpRouteTriggerSettings?.path ===
    '/permavent/sales-statistics' &&
  logicFunction.httpRouteTriggerSettings.httpMethod === 'POST' &&
  logicFunction.httpRouteTriggerSettings.isAuthRequired;
