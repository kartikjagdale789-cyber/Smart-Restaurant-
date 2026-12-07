import { io } from 'socket.io-client';

function getSocketOrigin() {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return apiUrl.replace(/\/api\/?$/, '');
}

export function createStaffSocket(token) {
  return io(getSocketOrigin(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
}

export function createCustomerSocket(tableSessionToken) {
  return io(getSocketOrigin(), {
    auth: { tableSessionToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
}

/**
 * Generates a gentle Web Audio chime for new tickets or ready/delay alerts without external files.
 */
export function playAlertChime(kind = 'info') {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'urgent' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(kind === 'urgent' ? 880 : 660, ctx.currentTime);
    osc.frequency.setValueAtTime(kind === 'urgent' ? 1046 : 880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function sendBrowserNotification(title, body) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch {
    // Ignore if unsupported
  }
}
