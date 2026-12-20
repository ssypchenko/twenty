import { isPermaventCategoryPerformanceRoute } from 'src/engine/core-modules/logic-function/logic-function-trigger/triggers/route/utils/is-permavent-category-performance-route.util';

describe('isPermaventCategoryPerformanceRoute', () => {
  const route = {
    universalIdentifier: '1a4bf1dd-a232-49e9-8080-c4983c1b42f8',
    httpRouteTriggerSettings: {
      path: '/permavent/sales-statistics',
      httpMethod: 'POST',
      isAuthRequired: true,
    },
  };

  it('allows trusted context only for the authenticated Sales Statistics route', () => {
    expect(isPermaventCategoryPerformanceRoute(route)).toBe(true);
  });

  it.each([
    { universalIdentifier: 'another-function' },
    {
      httpRouteTriggerSettings: {
        ...route.httpRouteTriggerSettings,
        path: '/another/path',
      },
    },
    {
      httpRouteTriggerSettings: {
        ...route.httpRouteTriggerSettings,
        httpMethod: 'GET',
      },
    },
    {
      httpRouteTriggerSettings: {
        ...route.httpRouteTriggerSettings,
        isAuthRequired: false,
      },
    },
  ])('rejects an unrelated route %#', (override) => {
    expect(isPermaventCategoryPerformanceRoute({ ...route, ...override })).toBe(
      false,
    );
  });
});
