// POST /api/chat-bridge — copy live chat messages between our chat and Seraphmedia's (src/lib/chatBridge.ts).
// Takes nothing from the caller: it only moves messages already saved in either chat, so it is open to visitors.
import type { APIRoute } from 'astro';
import { db, json } from '../../lib/server';
import { bridgeChat } from '../../lib/chatBridge';

export const prerender = false;

export const POST: APIRoute = async () => {
  const sb = db();
  if (sb) await bridgeChat(sb).catch(() => null);
  return json({ ok: true });
};
