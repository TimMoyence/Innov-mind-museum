import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../../..');

describe('RAZ-M12-XCODE-CLOUD', () => {
  it('RAZ-M12-XCODE-CLOUD · aucun fichier de ios/Pods n’est laissé hors de git par le .gitignore', () => {
    const ignored = execFileSync(
      'git',
      ['ls-files', '--others', '--ignored', '--exclude-standard', 'museum-frontend/ios/Pods'],
      { cwd: ROOT, encoding: 'utf8' },
    )
      .split('\n')
      .filter((path) => path !== '' && !path.includes('/xcuserdata/'));

    expect(ignored).toEqual([]);
  });
});
