import { type QueryRunner } from 'typeorm';

import { CreatePermaventUserAuditEntryFastInstanceCommand } from 'src/database/commands/upgrade-version-command/2-69/2-69-instance-command-fast-1796722562000-create-permavent-user-audit-entry';

describe('CreatePermaventUserAuditEntryFastInstanceCommand', () => {
  it('creates the table and indexes idempotently', async () => {
    const query = jest.fn();
    const command = new CreatePermaventUserAuditEntryFastInstanceCommand();

    await command.up({ query } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledTimes(4);
    for (const [sql] of query.mock.calls) {
      expect(sql).toContain('IF NOT EXISTS');
    }
  });

  it('does not drop retained audit history during source rollback', async () => {
    const query = jest.fn();
    const command = new CreatePermaventUserAuditEntryFastInstanceCommand();

    await command.down({ query } as unknown as QueryRunner);

    expect(query).not.toHaveBeenCalled();
  });
});
