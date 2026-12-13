/**
 * @dikzz/baileys
 * A simple configuration baileys.
 * Created by Dikz Project
 */

// =============================================
// CREDENTIALS
// =============================================

export {
    credentials
} from './src/creds.js';

// =============================================
// SOCKET
// =============================================

export {
    makeSockets
} from './src/socket.js';

// =============================================
// AUTHENTICATION / SESSION
// =============================================

export {
    sessions
} from './src/session.js';

// =============================================
// CONNECTION
// =============================================

export {
    connections
} from './src/connection.js';

// =============================================
// MESSAGE HANDLER
// =============================================

export {
    default as messageHandler,
    registerMessageEvents
} from './src/message.js';
