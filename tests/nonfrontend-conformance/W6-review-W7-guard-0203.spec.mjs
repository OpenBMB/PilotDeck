import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

test('W6 independent static review: failed Windows git status throws before update interpretation', () => {
  const source = readFileSync('install.ps1', 'utf8');
  assert.match(source, /function Write-Fail\(\[string\]\$Message\) \{ throw \$Message \}/);
  const start = source.indexOf('function Install-OrUpdateRepo');
  const guard = source.indexOf('$dirty = @(& git status --porcelain --untracked-files=all)', start);
  assert.ok(guard > start);
  assert.match(source.slice(guard), /^\$dirty = @\(& git status --porcelain --untracked-files=all\)\s+\$statusExitCode = \$LASTEXITCODE\s+if \(\$statusExitCode -ne 0\) \{\s+Write-Fail "git status failed while checking \$InstallDir \(exit code \$statusExitCode\)\. Refusing to update\."\s+\}/);
  const failureEnd = source.indexOf('\n        }', guard);
  for (const operation of ['if ($dirty.Count -gt 0)', '& git fetch --depth 1 origin $Branch', '& git checkout $Branch', '& git reset --hard "origin/$Branch"']) {
    assert.ok(source.indexOf(operation, guard) > failureEnd, operation);
  }
});
