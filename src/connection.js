import { DisconnectReason } from "baileys";
import { Boom } from "@hapi/boom";
import qrcode from "qrcode-terminal";

export function connections(
  sock,
  isPairing,
  connectToWhatsApp
) {
  sock.ev.on("connection.update", async (update) => {
    const { qr, connection: status, lastDisconnect } = update;

    if (!isPairing && qr) {
      qrcode.generate(qr, { small: true });
    }

    if (status === "open") {
      console.log(`User: ${sock.user.id?.split(":")[0] || "Connected"}`);
      console.log("Bot Active!");
    }

    if (status === "close") {
      // Ambil statusCode dengan aman menggunakan Boom
      const statusCode = new Boom(lastDisconnect?.error)?.output?.statusCode;
      
      console.log(`Koneksi terputus. Kode Error: ${statusCode || "Unknown"}`);

      // Cek apakah alasan putus BUKAN karena Logged Out atau Banned (403)
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut && statusCode !== 403;

      if (shouldReconnect) {
        console.log("Reconnected in 3 seconds...");
        
        // Beri jeda waktu (delay) agar socket lama sempat tertutup sempurna 
        // dan tidak memicu spam/rate-limit dari server WhatsApp
        setTimeout(() => {
          connectToWhatsApp();
        }, 3000);
      } else {
        console.log("Sesi keluar (Logged Out) atau diblokir. Hapus folder sesi (session/) untuk scan ulang!", false);
      }
    }
  });
};
