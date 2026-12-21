import { useEffect, useRef, useState } from 'react';
import { Download, ImageOff } from 'lucide-react';
import { Modal, SecondaryButton } from '../ui/Primitives';
import { imageBlob, MAX_PREVIEW_BYTES } from '../../lib/crmFiles';
import { useLanguage } from '../../locales/language';

// Shows an image attachment inline. It loads when it scrolls into view and opens full size in a dialog.
// Files that are not really images render nothing, so only the download link remains.
export function ChatImage({ fileName, fileBytes = 0, source, onDownload, onLoad }) {
  const { t } = useLanguage();
  const box = useRef(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');
  const [state, setState] = useState({ status: 'idle', url: '' });
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element || visible) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
    }, { rootMargin: '200px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible || fileBytes > MAX_PREVIEW_BYTES) return undefined;
    let cancelled = false;
    let url = '';
    imageBlob(source).then((blob) => {
      if (cancelled) return;
      if (!blob) {
        setState({ status: 'unsupported', url: '' });
        return;
      }
      url = URL.createObjectURL(blob);
      setState({ status: 'ready', url });
    }).catch(() => {
      if (!cancelled) setState({ status: 'failed', url: '' });
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [visible, source, fileBytes]);

  if (fileBytes > MAX_PREVIEW_BYTES || state.status === 'unsupported') return null;
  if (state.status === 'failed') {
    return (
      <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#665D74]">
        <ImageOff size={14} aria-hidden="true" />{t('The image could not be shown.')}
      </p>
    );
  }
  if (state.status !== 'ready') {
    return (
      <div ref={box} role="status" className="chat-image-placeholder mt-1.5 flex h-36 w-52 max-w-full items-center justify-center rounded-lg bg-white/70 text-xs text-[#665D74]">
        {t('Loading image…')}
      </div>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t`Open image ${fileName}`}
        className="chat-image mt-1.5 block max-w-full overflow-hidden rounded-lg border border-[#E7E0ED] bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#401457]">
        <img src={state.url} alt={fileName} onLoad={onLoad} className="block max-h-64 max-w-full object-contain" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={fileName} maxWidth="max-w-4xl">
        <div className="grid gap-4">
          <img src={state.url} alt={fileName} className="mx-auto block max-h-[70vh] max-w-full object-contain" />
          <div className="flex justify-end">
            <SecondaryButton onClick={onDownload}><Download size={15} aria-hidden="true" />{t('Download')}</SecondaryButton>
          </div>
        </div>
      </Modal>
    </>
  );
}
