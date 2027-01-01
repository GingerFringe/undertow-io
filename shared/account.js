// Signing in is optional. It ties a captain to a Google account, so the same captain is there on every device.
export const SIGN_IN_COINS = 200; // once, the first time

const hex = async text => {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash).slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
};
/** The server never keeps a private code or an account number itself, only a fingerprint. kind keeps the uses apart. */
export const fingerprint = (kind, text) => hex(`${kind}:${text}`);
/** Google repeats this in its note, so the note is only good for the device with this private code. */
export const nonceFor = token => fingerprint('signin', token);
