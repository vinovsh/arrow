import {readFileSync} from 'fs';
import {join} from 'path';

function readProjectFile(path: string): string {
  return readFileSync(join(__dirname, '..', path), 'utf8');
}

it('keeps the npm package and both lockfile versions in sync with Android', () => {
  const gradle = readProjectFile('android/app/build.gradle');
  const version = gradle.match(/^\s*versionName\s+['"]([^'"]+)['"]/m)?.[1];
  expect(version).toBeDefined();

  const manifest = JSON.parse(readProjectFile('package.json'));
  const lock = JSON.parse(readProjectFile('package-lock.json'));
  expect(manifest.version).toBe(version);
  expect(lock.version).toBe(version);
  expect(lock.packages[''].version).toBe(version);
});
