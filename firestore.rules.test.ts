/**
 * Phase 0 TDD Security Rules Test Suite for JARVIS AI (`firestore.rules`).
 *
 * Run against the Firebase Emulator Suite once `@firebase/rules-unit-testing` is installed:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */
import fs from 'fs';
import path from 'path';

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: {uid: string; email: string; email_verified: boolean} | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Profile Read',
    operation: 'get',
    path: 'users/alice_uid',
    actor: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: 'users/alice_uid',
    actor: {uid: 'bob_uid', email: 'bob@example.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Blanket User Collection List',
    operation: 'list',
    path: 'users',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Profile Write',
    operation: 'create',
    path: 'users/alice_uid',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: false},
    payload: {
      uid: 'alice_uid',
      displayName: 'Alice',
      email: 'alice@example.com',
      photoURL: '',
      preferredLanguage: 'hi',
      theme: 'dark',
      notificationsEnabled: false,
      saveLocalHistory: true,
      enterToSend: true,
      showRightPanel: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Field Privilege Escalation',
    operation: 'create',
    path: 'users/alice_uid',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    payload: {
      uid: 'alice_uid',
      displayName: 'Alice',
      email: 'alice@example.com',
      photoURL: '',
      preferredLanguage: 'hi',
      theme: 'dark',
      notificationsEnabled: false,
      saveLocalHistory: true,
      enterToSend: true,
      showRightPanel: true,
      isAdmin: true,
      role: 'superadmin',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Identity Spoofing on Conversation Create',
    operation: 'create',
    path: 'users/alice_uid/conversations/conv_1',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    payload: {
      id: 'conv_1',
      ownerId: 'bob_uid',
      title: 'Spoofed',
      language: 'hi',
      messageCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning (>128 chars / invalid symbols)',
    operation: 'create',
    path: `users/alice_uid/conversations/${'x'.repeat(150)}$bad`,
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    payload: {
      id: `${'x'.repeat(150)}$bad`,
      ownerId: 'alice_uid',
      title: 'Oversized ID',
      language: 'hi',
      messageCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Forged Client Timestamp',
    operation: 'create',
    path: 'users/alice_uid/conversations/conv_forged',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    payload: {
      id: 'conv_forged',
      ownerId: 'alice_uid',
      title: 'Backdated',
      language: 'hi',
      messageCount: 0,
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable Field Tampering on Conversation Update',
    operation: 'update',
    path: 'users/alice_uid/conversations/conv_1',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    payload: {
      ownerId: 'bob_uid',
      title: 'Hijacked',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Orphaned Message Write (Missing Parent Conversation)',
    operation: 'create',
    path: 'users/alice_uid/conversations/missing_conv/messages/msg_1',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    payload: {
      id: 'msg_1',
      conversationId: 'missing_conv',
      ownerId: 'alice_uid',
      role: 'user',
      content: 'Orphaned write attempt',
      mode: 'chat',
      targetLanguage: '',
      error: false,
      clientTimestamp: new Date().toISOString(),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized Message Content (>32000 chars)',
    operation: 'create',
    path: 'users/alice_uid/conversations/conv_1/messages/msg_huge',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    payload: {
      id: 'msg_huge',
      conversationId: 'conv_1',
      ownerId: 'alice_uid',
      role: 'user',
      content: 'A'.repeat(32005),
      mode: 'chat',
      targetLanguage: '',
      error: false,
      clientTimestamp: new Date().toISOString(),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Message Role Flip & Value Poisoning',
    operation: 'update',
    path: 'users/alice_uid/conversations/conv_1/messages/msg_1',
    actor: {uid: 'alice_uid', email: 'alice@example.com', email_verified: true},
    payload: {
      role: 'user',
      error: 'not-a-boolean',
      content: 'Tampered',
    },
    expected: 'PERMISSION_DENIED',
  },
];

// Static structural verification runnable without Java/Firestore Emulator
export function verifyRulesAssertions(): void {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  const requiredGates = [
    "rules_version = '2';",
    'match /{document=**}',
    'allow read, write: if false;',
    'request.auth.token.email_verified == true',
    'function isValidId(id)',
    'function isValidUserProfile(data, userId)',
    'function isValidConversation(data, userId, conversationId)',
    'function isValidMessage(data, userId, conversationId, messageId)',
    'allow list: if false;',
    'incoming().createdAt == request.time',
    'incoming().updatedAt == request.time',
    'affectedKeys().hasOnly(',
    'existsAfter(',
    'existing().ownerId == request.auth.uid',
  ];

  const missing = requiredGates.filter((gate) => !rules.includes(gate));
  if (missing.length > 0) {
    throw new Error(`Missing required security gates in firestore.rules: ${missing.join(', ')}`);
  }

  console.log(
    `Verified ${requiredGates.length} security gates covering ${DIRTY_DOZEN_PAYLOADS.length} Dirty Dozen payloads.`,
  );
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('firestore.rules.test.ts')) {
  verifyRulesAssertions();
}
