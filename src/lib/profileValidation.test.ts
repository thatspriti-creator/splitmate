import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAvatarInitials, validateProfileInput } from './profileValidation';

test('resolveAvatarInitials uses custom initials when provided and falls back to name initials', () => {
  assert.equal(resolveAvatarInitials('Aarav Mehta'), 'AM');
  assert.equal(resolveAvatarInitials('Aarav Mehta', 'av'), 'AV');
  assert.equal(resolveAvatarInitials('Priya'), 'PR');
  assert.equal(resolveAvatarInitials('Aarav Mehta', '  x9! '), 'X9');
});

test('validateProfileInput accepts valid profile fields and normalizes values', () => {
  const res = validateProfileInput({
    name: '  Aarav   Sharma ',
    upiId: 'Aarav.Sharma@OKHDFCBANK',
    email: 'AARAV@SplitMate.in ',
    phone: '+91 98450 12345',
    monthlyBudgetLimit: 25000.4,
    avatarColor: '#10B981',
    avatarInitials: 'as',
  });

  assert.equal(res.valid, true);
  assert.equal(res.normalized.name, 'Aarav Sharma');
  assert.equal(res.normalized.upiId, 'aarav.sharma@okhdfcbank');
  assert.equal(res.normalized.email, 'aarav@splitmate.in');
  assert.equal(res.normalized.phone, '+91 98450 12345');
  assert.equal(res.normalized.monthlyBudgetLimit, 25000);
  assert.equal(res.normalized.avatarColor, '#10B981');
  assert.equal(res.normalized.avatarInitials, 'AS');
});

test('validateProfileInput rejects empty names, malformed UPI IDs, invalid emails, and low budgets', () => {
  const res = validateProfileInput({
    name: ' ',
    upiId: 'not-a-valid-upi',
    email: 'bad-email',
    phone: '123',
    monthlyBudgetLimit: 200,
    avatarColor: 'purple',
  });

  assert.equal(res.valid, false);
  assert.match(res.errors.name ?? '', /at least 2/i);
  assert.match(res.errors.upiId ?? '', /valid upi id/i);
  assert.match(res.errors.email ?? '', /valid email/i);
  assert.match(res.errors.phone ?? '', /valid phone/i);
  assert.match(res.errors.monthlyBudgetLimit ?? '', /₹500/i);
  assert.match(res.errors.avatarColor ?? '', /accent color/i);
});
