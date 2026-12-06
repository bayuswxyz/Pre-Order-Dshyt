import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTemanQrisClientHttpError,
  parseTemanQrisJsonSafe,
} from './temanqrisError.ts';

test('parseTemanQrisJsonSafe safely parses valid objects and ignores HTML', () => {
  assert.deepEqual(
    parseTemanQrisJsonSafe('{"error":"KYC required"}'),
    { error: 'KYC required' }
  );
  assert.deepEqual(parseTemanQrisJsonSafe('<!DOCTYPE html><html>403</html>'), {});
  assert.deepEqual(parseTemanQrisJsonSafe(''), {});
});

test('formatTemanQrisClientHttpError extracts JSON errors and diagnoses HTML 403 edge blocks', () => {
  assert.equal(
    formatTemanQrisClientHttpError(
      403,
      '{"error":"Akun Anda tidak memiliki izin akses admin Kopi D’SHYT."}',
      { error: 'Akun Anda tidak memiliki izin akses admin Kopi D’SHYT.' }
    ),
    'Akun Anda tidak memiliki izin akses admin Kopi D’SHYT.'
  );

  assert.match(
    formatTemanQrisClientHttpError(
      403,
      '<html><title>Vercel Security Checkpoint</title></html>',
      {}
    ),
    /diblokir Vercel \(HTTP 403\)/
  );

  assert.match(
    formatTemanQrisClientHttpError(403, '<html><body>403 Forbidden</body></html>', {}),
    /halaman HTML 403/
  );
  assert.match(
    formatTemanQrisClientHttpError(
      403,
      '<html><head><title>Error 403 (Forbidden)!!1</title></head><body>403</body></html>',
      {}
    ),
    /Error 403 \(Forbidden\)!!1/
  );
});
