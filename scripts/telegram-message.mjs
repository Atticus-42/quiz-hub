// Sends one prepared message (data/messages/<file>.json: { text, photo? }) to the class group. Manual use only.
// It never retries: after a timeout, look in the group before sending again.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function loadMessage(file, root = join(import.meta.dirname, '..')) {
  if (!/^[a-z0-9-]+\.json$/.test(file || '')) throw new Error('MESSAGE_FILE must be a file name in data/messages/');
  const { text, photo, ...rest } = JSON.parse(readFileSync(join(root, 'data', 'messages', file), 'utf8'));
  if (Object.keys(rest).length) throw new Error('A message has only text and photo');
  if (typeof text !== 'string' || !text.trim() || text.length > (photo ? 1024 : 4096)) throw new Error('text is missing or too long');
  if (photo !== undefined && !/^https:\/\/atticus-42\.github\.io\/quiz-hub\/assets\/[\w./-]+$/.test(photo)) throw new Error('photo must be a file already on the class site');
  return { text, photo };
}

export function buildRequest({ text, photo }, chatId, topicId) {
  const to = { chat_id: chatId, ...(topicId ? { message_thread_id: Number(topicId) } : {}) };
  return photo ? { method: 'sendPhoto', body: { ...to, photo, caption: text } } : { method: 'sendMessage', body: { ...to, text } };
}

export async function sendMessage(message, { token, chatId, topicId, fetchFn = fetch }) {
  if (!token || !chatId) throw new Error('Telegram is not connected');
  const { method, body } = buildRequest(message, chatId, topicId);
  let response;
  try {
    response = await fetchFn(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  } catch { throw new Error('No answer from Telegram: check the group before sending again'); } // never print the URL, it holds the token
  const result = await response.json().catch(() => ({}));
  if (!result.ok) throw new Error(`Telegram refused the message (${response.status}): ${result.description || 'no reason given'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const message = loadMessage(process.env.MESSAGE_FILE);
  if (process.argv.includes('--preview')) console.log(message.text + (message.photo ? `\n\n[photo: ${message.photo}]` : ''));
  else {
    await sendMessage(message, { token: process.env.TELEGRAM_BOT_TOKEN, chatId: process.env.TELEGRAM_CHAT_ID, topicId: process.env.TELEGRAM_TOPIC_ID });
    console.log('Sent.');
  }
}
