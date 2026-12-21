import { useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router';
import { isTelegramApp, matchTheme, onTelegramEvent, setBackButton } from '../../lib/telegramWebApp';
import { useLanguage } from '../../locales/language';

// App-style bottom navigation inside the Telegram Mini App. Telegram's own Back button
// appears on pages other than the tabs and goes back in the app's history.
export function TelegramTabBar({ items }) {
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const enabled = isTelegramApp();
  const home = items[0]?.to || '/';
  const atTab = items.some(({ to }) => to === location.pathname);

  useEffect(() => {
    if (enabled) setBackButton(!atTab);
  }, [enabled, atTab]);

  // The appearance setting can change while the app is open.
  useEffect(() => {
    if (enabled) matchTheme();
  });

  useEffect(() => {
    if (!enabled) return undefined;
    return onTelegramEvent('back_button_pressed', () => {
      if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
      else navigate(home, { replace: true });
    });
  }, [enabled, navigate, home]);

  if (!enabled) return null;
  return (
    <nav className="tg-tabbar" aria-label={t('App navigation')}>
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end}>
          <Icon size={20} aria-hidden="true" />
          <span>{t(label)}</span>
        </NavLink>
      ))}
    </nav>
  );
}
