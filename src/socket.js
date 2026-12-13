import {
  makeWASocket,
  useMultiFileAuthState,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  Browsers
} from "baileys";
import pino from 'pino';
import NodeCache from 'node-cache'

export async function makeSockets(
  state,
  isPairing
) {
  const cacheGroup = new Map();
  setInterval(() => {
    cacheGroup.clear();
  }, 1000 * 60 * 5); 

  const msgRetryCounterCache = new NodeCache();
  const { version } = await fetchLatestBaileysVersion() || fetchLatestWaWebVersion();
  const browser = Browsers.ubuntu('chrome');
  const logger = pino({ level: 'silent' });
  const sock = (makeWASocket.default || makeWASocket)({
      version,
      logger,
      printQRInTerminal: !isPairing,
      browser: Browsers.ubuntu("Chrome"),
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, logger)
      },
      msgRetryCounterCache,
      generateHighQualityLinkPreview: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      keepAliveIntervalMs: 30000,
      connectTimeoutMs: 60000,
      cachedGroupMetadata: async (jid) => cacheGroup.get(jid)
  }); 

  return sock ;
}
