import { Platform } from 'react-native';
import { readSignupToken } from './signup';

function captureSignupToken() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const { hash, pathname, search } = window.location;
  const token = readSignupToken(hash);
  if (token !== null) {
    const params = new URLSearchParams(search);
    if (params.get('confirm') === 'signup') params.delete('confirm');
    const query = params.toString();
    window.history.replaceState(window.history.state, '', query ? pathname + '?' + query : pathname);
  }
  return token;
}

export let signupLinkToken = captureSignupToken();

export function clearSignupLinkToken() {
  signupLinkToken = null;
}
