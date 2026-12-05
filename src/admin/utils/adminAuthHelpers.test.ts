import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminEmailRedirectUrl,
  canRemoveAdminAccount,
  isMissingAdminSchemaError,
  normalizeAdminEmail,
  validateAdminRegistrationInput,
} from './adminAuthHelpers';

test('normalizeAdminEmail trims and lowercases email addresses', () => {
  assert.equal(normalizeAdminEmail('  Bayu@KopiDSHYT.ID '), 'bayu@kopidshyt.id');
});

test('validateAdminRegistrationInput validates name, email, password length, and confirmation match', () => {
  const missingName = validateAdminRegistrationInput({
    fullName: '  ',
    email: 'admin@kopidshyt.id',
    password: 'Password123',
    confirmPassword: 'Password123',
    requirePassword: true,
  });
  assert.equal(missingName.valid, false);

  const badEmail = validateAdminRegistrationInput({
    fullName: 'Bayu',
    email: 'bukan-email',
    password: 'Password123',
    confirmPassword: 'Password123',
    requirePassword: true,
  });
  assert.equal(badEmail.valid, false);

  const shortPass = validateAdminRegistrationInput({
    fullName: 'Bayu',
    email: 'bayu@kopidshyt.id',
    password: '123',
    confirmPassword: '123',
    requirePassword: true,
  });
  assert.equal(shortPass.valid, false);

  const mismatchPass = validateAdminRegistrationInput({
    fullName: 'Bayu',
    email: 'bayu@kopidshyt.id',
    password: 'Password123',
    confirmPassword: 'Password999',
    requirePassword: true,
  });
  assert.equal(mismatchPass.valid, false);

  const ok = validateAdminRegistrationInput({
    fullName: ' Bayu Satrio ',
    email: 'BAYU@kopidshyt.id',
    password: 'Password123',
    confirmPassword: 'Password123',
    requirePassword: true,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedEmail, 'bayu@kopidshyt.id');
  assert.equal(ok.cleanName, 'Bayu Satrio');

  const whitelistOnly = validateAdminRegistrationInput({
    fullName: 'Kasir Shift 2',
    email: 'kasir@kopidshyt.id',
    password: '',
    requirePassword: false,
  });
  assert.equal(whitelistOnly.valid, true);
});

test('canRemoveAdminAccount blocks removing owner or self while allowing non-owner removal', () => {
  assert.equal(
    canRemoveAdminAccount({ email: 'owner@kopi.id', role: 'owner' }, 'other@kopi.id'),
    false
  );
  assert.equal(
    canRemoveAdminAccount({ email: 'kasir@kopi.id', role: 'admin' }, 'KASIR@kopi.id'),
    false
  );
  assert.equal(
    canRemoveAdminAccount({ email: 'kasir@kopi.id', role: 'admin' }, 'owner@kopi.id'),
    true
  );
});

test('isMissingAdminSchemaError detects missing Supabase RPC/table codes cleanly', () => {
  assert.equal(isMissingAdminSchemaError({ code: 'PGRST202', message: 'Not found' }), true);
  assert.equal(isMissingAdminSchemaError({ code: '42883', message: 'function does not exist' }), true);
  assert.equal(isMissingAdminSchemaError({ code: '42501', message: 'RLS violation' }), false);
});

test('buildAdminEmailRedirectUrl builds /admin redirect URL from origin and rejects invalid origins', () => {
  assert.equal(
    buildAdminEmailRedirectUrl('https://ais-dev-example.run.app/'),
    'https://ais-dev-example.run.app/admin'
  );
  assert.equal(buildAdminEmailRedirectUrl(''), undefined);
  assert.equal(buildAdminEmailRedirectUrl('javascript:alert(1)'), undefined);
});
