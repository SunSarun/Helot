// A small bridge to the Telegram Mini App host, so the CRM loads no third-party script.
// Launch parameters arrive in the URL hash when Telegram opens /tg. They are kept for this tab only.
// Protocol: https://core.telegram.org/api/web-events

import { readProjectStorage } from './projectStorage';

const STORAGE_KEY = 'helot.telegramLaunch';
const listeners = new Map();

function readHash() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const initData = hash.get('tgWebAppData') || '';
  if (!initData) return null;
  return { initData, platform: hash.get('tgWebAppPlatform') || '', version: hash.get('tgWebAppVersion') || '' };
}

function stored() {
  try {
    return JSON.parse(readProjectStorage(sessionStorage, STORAGE_KEY, 'shalom.telegramLaunch') || 'null');
  } catch {
    return null;
  }
}

let launch = stored();
if (launch) document.documentElement.classList.add('tg-app');

// Read the launch parameters once on /tg and remove them from the address bar.
export function captureLaunch() {
  const fresh = readHash();
  if (fresh) {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Private modes may refuse storage. The app still works until the page reloads.
    }
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    launch = fresh;
  }
  if (launch) document.documentElement.classList.add('tg-app');
  return launch;
}

export function isTelegramApp() {
  return Boolean(launch);
}

function postEvent(eventType, eventData = {}) {
  if (!launch) return;
  try {
    if (window.TelegramWebviewProxy?.postEvent) {
      window.TelegramWebviewProxy.postEvent(eventType, JSON.stringify(eventData));
    } else if (window.parent !== window) {
      window.parent.postMessage(JSON.stringify({ eventType, eventData }), 'https://web.telegram.org');
    }
  } catch {
    // Older hosts ignore unknown events.
  }
}

function receive(eventType, eventData) {
  for (const handler of listeners.get(eventType) || []) handler(eventData);
}

// Native apps call Telegram.WebView.receiveEvent. Telegram Web posts messages to the frame.
if (typeof window !== 'undefined') {
  window.Telegram = window.Telegram || {};
  window.Telegram.WebView = window.Telegram.WebView || { receiveEvent: receive };
  window.TelegramGameProxy = window.TelegramGameProxy || { receiveEvent: receive };
  window.addEventListener('message', (event) => {
    if (event.origin !== 'https://web.telegram.org' || event.source !== window.parent) return;
    try {
      const { eventType, eventData } = JSON.parse(event.data);
      if (typeof eventType === 'string') receive(eventType, eventData);
    } catch {
      // Not a Telegram event.
    }
  });
}

export function onTelegramEvent(eventType, handler) {
  if (!listeners.has(eventType)) listeners.set(eventType, new Set());
  listeners.get(eventType).add(handler);
  return () => listeners.get(eventType).delete(handler);
}

export function setBackButton(visible) {
  postEvent('web_app_setup_back_button', { is_visible: visible });
}

let paintedTheme = '';

// Match Telegram's header and background to the CRM's light or dark appearance.
export function matchTheme() {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  if (!launch || theme === paintedTheme) return;
  // The palette tokens (index.css, appearance.css) are #RRGGBB, the form Telegram accepts.
  const style = getComputedStyle(document.documentElement);
  const [surface, canvas] = ['--color-surface', '--color-canvas'].map((name) => style.getPropertyValue(name).trim());
  if (!surface || !canvas) return; // the stylesheet has not applied yet: try again on the next call
  paintedTheme = theme;
  postEvent('web_app_set_header_color', { color: surface });
  postEvent('web_app_set_background_color', { color: canvas });
  postEvent('web_app_set_bottom_bar_color', { color: surface });
}

// Tell Telegram the app has loaded and should use the full height.
export function announceReady() {
  postEvent('web_app_ready');
  postEvent('web_app_expand');
  matchTheme();
  // Scrolling a conversation should not swipe the app closed.
  postEvent('web_app_setup_swipe_behavior', { allow_vertical_swipe: false });
}
