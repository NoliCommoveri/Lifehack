import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteFromHash } from '../public/js/core/invite.js';

test('the setup link is read exactly as typed, symbols and all', () => {
  assert.equal(inviteFromHash('#invite=Abc123def456'), 'Abc123def456');
  assert.equal(inviteFromHash('#invite=a+b&c%d#e'), 'a+b&c%d#e');      // symbols a password manager might use
  assert.equal(inviteFromHash('#invite=a%2Bb%26c'), 'a+b&c');            // or the same, encoded by a messaging app
  assert.equal(inviteFromHash('#invite= Abc123\n def '), 'Abc123def');   // a stray space or line break from pasting
  assert.equal(inviteFromHash('#pair=K7M29QXP'), '');
  assert.equal(inviteFromHash(''), '');
});
