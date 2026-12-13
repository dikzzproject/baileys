export function credentials(sock, saveCreds) {
  if (!sock) {
    throw new Error('Invalid baileys sockets!');
    return;
  }

  if (typeof saveCreds !== 'function') {
    throw new Error('saveCreds is not a function!');
    return;
  }

  sock.ev.on('creds.update', saveCreds);
}
