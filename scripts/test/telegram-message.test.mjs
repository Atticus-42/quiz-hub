import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadMessage, buildRequest, sendMessage } from '../telegram-message.mjs';

test('every prepared message is valid, and only files in data/messages can be sent', () => {
  for (const file of readdirSync(join(import.meta.dirname, '..', '..', 'data', 'messages'))) assert.ok(loadMessage(file).text);
  for (const file of ['../stoic.json', '', undefined, 'a/b.json']) assert.throws(() => loadMessage(file), /MESSAGE_FILE/);
});

test('a photo message uses its text as the caption; the topic is optional', () => {
  assert.deepEqual(buildRequest({ text: 'Hi', photo: 'p' }, '-1', ''), { method: 'sendPhoto', body: { chat_id: '-1', photo: 'p', caption: 'Hi' } });
  assert.deepEqual(buildRequest({ text: 'Hi' }, '-1', '7'), { method: 'sendMessage', body: { chat_id: '-1', message_thread_id: 7, text: 'Hi' } });
});

test('it sends once, never retries, and errors never contain the token', async () => {
  for (const fetchFn of [async () => { throw new Error('https://api.telegram.org/botSECRET/'); }, async () => ({ status: 400, json: async () => ({ ok: false, description: 'chat not found' }) })]) {
    let calls = 0;
    await assert.rejects(sendMessage({ text: 'Hi' }, { token: 'SECRET', chatId: '-1', fetchFn: (...a) => { calls++; return fetchFn(...a); } }), error => !error.message.includes('SECRET'));
    assert.equal(calls, 1);
  }
});
