import { useMultiFileAuthState } from 'baileys';

export async function sessions(session_name) {
  const sessionName = session_name.length !== 0 ? session_name : 'auth_session'
  return await useMultiFileAuthState(session_name);
 }

