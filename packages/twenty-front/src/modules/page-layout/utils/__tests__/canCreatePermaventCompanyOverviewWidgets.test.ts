import { canCreatePermaventCompanyOverviewWidgets } from '@/page-layout/utils/canCreatePermaventCompanyOverviewWidgets';

describe('canCreatePermaventCompanyOverviewWidgets', () => {
  it.each(['company', 'branch'])(
    'should allow %s widgets when the feature is enabled',
    (objectName) => {
      expect(
        canCreatePermaventCompanyOverviewWidgets({
          isFeatureEnabled: true,
          targetObjectNameSingular: objectName,
        }),
      ).toBe(true);
    },
  );

  it.each(['company', 'branch'])(
    'should reject %s widgets when the feature is disabled',
    (objectName) => {
      expect(
        canCreatePermaventCompanyOverviewWidgets({
          isFeatureEnabled: false,
          targetObjectNameSingular: objectName,
        }),
      ).toBe(false);
    },
  );

  it('should reject widgets for other objects', () => {
    expect(
      canCreatePermaventCompanyOverviewWidgets({
        isFeatureEnabled: true,
        targetObjectNameSingular: 'person',
      }),
    ).toBe(false);
  });
});
