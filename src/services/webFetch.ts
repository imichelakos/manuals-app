/** Αιτήματα της αυτόματης εύρεσης μέσω iOS (ios/App/App/WebFetchPlugin.swift): χωρίς CORS, χωρίς cookies, έως maxBytes. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { userLanguages } from '@/i18n';
import type { Fetcher } from './manualFinder/client';

interface WebFetchPlugin {
  get(o: { url: string; id: string; maxBytes: number; agent: string; languages: string }): Promise<{ status: number; url: string; type: string; path: string }>;
  cancel(o: { id: string }): Promise<void>;
  discard(o: { path: string }): Promise<void>;
}
// στο επίπεδο του module: τα plugins του Capacitor είναι Proxy που «απαντούν» και σε `then`
const WebFetch = registerPlugin<WebFetchPlugin>('WebFetch');
export const webFetchAvailable = Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('WebFetch');

export const nativeFetcher: Fetcher = async (url, { maxBytes, signal }) => {
  if (signal.aborted) throw new Error('cancelled');
  const id = crypto.randomUUID();
  const onAbort = () => void WebFetch.cancel({ id });
  signal.addEventListener('abort', onAbort);
  try {
    const r = await WebFetch.get({ url, id, maxBytes, agent: 'Manualex/1.0', languages: userLanguages().slice(0, 3).join(',') });
    try {
      const body = new Uint8Array(await (await fetch(Capacitor.convertFileSrc(r.path))).arrayBuffer());
      return { status: r.status, url: r.url, type: r.type, body };
    } finally { void WebFetch.discard({ path: r.path }).catch(() => {}); }
  } finally { signal.removeEventListener('abort', onAbort); }
};
