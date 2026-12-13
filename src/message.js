import { downloadMediaMessage,
         getContentType,
         prepareWAMessageMedia
       } from 'baileys';
import { spawn } from 'child_process';
import { randomBytes } from 'node:crypto';

let isPatched = false;
function patchProto(M) {
  if (isPatched) return;
  isPatched = true;

  const patches = [
    [M, 'audioStickerMessage', 1074, M.FutureProofMessage],
    [M.StickerMessage, 'audioMessage', 210, M.AudioMessage],
  ];

  for (const [type, field, tag, schema] of patches) {
    if (!type || !schema) continue;
    const origEncode = type.encode;
    type.encode = (message, writer) =>
      message[field]
        ? schema
            .encode(
              message[field],
              origEncode(message, writer).uint32(tag).fork()
            )
            .ldelim()
        : origEncode(message, writer);
  }
}

const messageHandler = {
    name: 'messages.upsert',

    // =========================================
    // MESSAGE EVENT
    // =========================================

    async exec(sock, events, options = {}) {
        const {
            messages,
            type
        } = events;

        const {
            prefix = ['!', '.'],
            onMessage,
            onCommand,
            onError = console.error,
            fromMe = false
        } = options;

        if (type !== 'notify') return;

        for (const raw of messages) {
            try {
                if (!raw.message) continue;
                if (!fromMe && raw.key.fromMe) continue;

                // Serialize message
                const context = this.serialize(raw, {
                    sock,
                    type,
                    prefix
                });

                // Message callback
                if (typeof onMessage === 'function') {
                    await onMessage(context);
                }

                // Command callback
                if (context.isCommand && typeof onCommand === 'function') {
                    await onCommand(context);
                }

            } catch (error) {
                onError(error, raw);
            }
        }
    },

    // =========================================
    // MESSAGE SERIALIZER
    // =========================================

    serialize(raw, options = {}) {
        const {
            sock,
            type,
            prefix
        } = options;

        const jid = raw.key.remoteJid;
        const sender = raw.key.participant
            || raw.key.participantAlt
            || jid;

        const group = jid?.endsWith('@g.us') || false;
        const m = raw.message;

        // Extract message text
        const body =
            m.conversation ||
            m.extendedTextMessage?.text ||
            m.imageMessage?.caption ||
            m.videoMessage?.caption ||
            m.documentMessage?.caption ||
            m.buttonsResponseMessage?.selectedDisplayText ||
            m.listResponseMessage?.title ||
            '';

        // Parse command (mendukung string maupun array prefix)
        const prefixList = Array.isArray(prefix)
            ? [...prefix].filter(Boolean).sort((a, b) => b.length - a.length)
            : (prefix ? [prefix] : []);

        const matchedPrefix = prefixList.find(p => body.startsWith(p)) || null;
        const isCommand = Boolean(matchedPrefix);

        const content = isCommand
            ? body.slice(matchedPrefix.length).trim()
            : body.trim();

        const parsed = content
            ? content.split(/\s+/)
            : [];

        const command = isCommand
            ? (parsed.shift()?.toLowerCase() || '')
            : '';

        const args = parsed;

        const text = args.join(' ');

        // Message context
        const context = {
            sock,
            type,

            // Raw message
            msg: raw,
            key: raw.key,

            // Chat information
            jid,
            sender,
            group,
            fromMe: raw.key.fromMe || false,

            // Message information
            m,
            body,
            text,

            // Command information
            prefix,
            matchedPrefix,
            isCommand,
            command,
            args,

            // Message handler
            reply: (text) => {
                return sock.sendMessage(
                    jid,
                    { text },
                    { quoted: raw }
                );
            },
            react: (emoji) => {
                return sock.sendMessage(jid, {
                    react: {
                        text: emoji,
                        key: raw.key
                    }
                });
              },
            sticker: (stc) => {
              return sock.sendMessage(jid, {
                  sticker: stc },{
                  quoted: raw
                });
            },
            soundSticker: async (stc, aud, sec) => {
              const prepAud = await prepareWAMessageMedia(
                  {
                    audio: aud,
                    mimetype: 'audio/mp4',
                    ptt: false,
                    seconds
                  },
                  { upload: sock.waUploadToServer }
                );
              
                const p = await prepareWAMessageMedia(
                  {
                    sticker: stc,
                    isAnimated: true
                  },
                  { upload: sock.waUploadToServer }
                );
              
                patchProto(p.constructor);
              
                const quotedContext = raw ? {
                  stanzaId: raw.key.id,
                  participant: raw.key.participant || raw.key.remoteJid,
                  quotedMessage: raw.message
                } : undefined;
              
                const payload = {
                  ...p,
                  stickerMessage: {
                    ...p.stickerMessage,
                    height: p.stickerMessage?.height || 512,
                    width: p.stickerMessage?.width || 512,
                    isAnimated: true,
                    audioMessage: prepAud.audioMessage,
                    contextInfo: quotedContext
                  },
                  messageContextInfo: {
                    messageSecret: randomBytes(32)
                  }
                };
              
               await sock.relayMessage(raw, payload, {});
            },
            image: (buff, caption) => {
              return sock.sendMessage(jid, {
                  image: buff,
                  caption },{
                  quoted: raw
                });
            },
            video: (buff, caption) => {
              return sock.sendMessage(jid, {
                  video: buff,
                  caption },{
                  quoted: raw
                });
            },
            audio: (strm, type, ptt = false, format) => {
              return sock.sendMessage(jid, {
                  audio: strm,
                  mimetype: `${type}`,
                  ptt,
                  fileName: `audio.${format}` },{
                  quoted: raw
                });
            },
            download: async (buff) => {
                return new Promise(async (res, rej) => {
                    try {
                        const vBuff = await downloadMediaMessage(buff, 'buffer', {}, {
                            reuploadRequest: sock.updateMediaMessage
                        });

                        if (vBuff && vBuff.length !== 0) {
                            res(vBuff);
                        } else {
                            rej(new Error('Error downloader media!'));
                        }
                    } catch (err) {
                        rej(err);
                    }
                });
            }
        };

        return context;
    },

    // =========================================
    // SEND MESSAGE
    // =========================================

    async sendMessage({
        sock,
        jid,
        text,
        quoted,
        ...options
    }) {
        return await sock.sendMessage(
            jid,
            { text, ...options },
            quoted ? { quoted } : {}
        );
    }
};

// =============================================
// REGISTER MESSAGE EVENT
// =============================================

export function registerMessageEvents(sock, options = {}) {
    if (!sock?.ev) {
        throw new TypeError('Invalid Baileys socket');
    }

    const listener = (events) => {
        messageHandler
            .exec(sock, events, options)
            .catch(error => {
                (options.onError || console.error)(error);
            });
    };

    sock.ev.on(messageHandler.name, listener);

    // Cleanup listener
    return () => {
        sock.ev.off(messageHandler.name, listener);
    };
}

export default messageHandler;
