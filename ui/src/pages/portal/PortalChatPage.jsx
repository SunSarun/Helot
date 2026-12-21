import { MessagesSquare, UsersRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { useLanguage } from '../../locales/language';
import PortalMessagesPage from './PortalMessagesPage';
import '../CommunicationsPage.css';

// Portal Messages: the company's conversation with the Shalom team, and one-to-one
// chats with colleagues from the same company.
export default function PortalChatPage() {
  const { t } = useLanguage();
  const [params] = useSearchParams();
  const colleagues = params.get('view') === 'colleagues';
  const tabs = (
    <nav aria-label={t('Messages')} className="flex flex-wrap items-center gap-1">
      <Link to="/portal/messages" className="chat-tab" aria-current={colleagues ? undefined : 'page'}>
        <MessagesSquare size={16} aria-hidden="true" />{t('Shalom Solution team')}
      </Link>
      <Link to="/portal/messages?view=colleagues" className="chat-tab" aria-current={colleagues ? 'page' : undefined}>
        <UsersRound size={16} aria-hidden="true" />{t('Colleagues')}
      </Link>
    </nav>
  );
  return (
    <div className="communications-messenger chat-page flex flex-col" data-channel={colleagues ? 'internal' : 'client'}>
      <PortalMessagesPage key={colleagues ? 'colleagues' : 'portal'} mode={colleagues ? 'colleagues' : 'portal'} tabs={tabs} />
    </div>
  );
}
