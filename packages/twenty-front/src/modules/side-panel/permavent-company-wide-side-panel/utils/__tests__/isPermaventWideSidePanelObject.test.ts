import { isPermaventWideSidePanelObject } from '@/side-panel/permavent-company-wide-side-panel/utils/isPermaventWideSidePanelObject';

describe('isPermaventWideSidePanelObject', () => {
  it.each(['company', 'branch'])(
    'enables wide mode for %s',
    (objectNameSingular) => {
      expect(isPermaventWideSidePanelObject(objectNameSingular)).toBe(true);
    },
  );

  it.each(['person', 'opportunity', undefined])(
    'keeps wide mode disabled for %s',
    (objectNameSingular) => {
      expect(isPermaventWideSidePanelObject(objectNameSingular)).toBe(false);
    },
  );
});
