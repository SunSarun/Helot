import { useSearchParams } from 'react-router';
import FileBrowser from '../components/files/FileBrowser';
import { PageHeader } from '../components/ui/Primitives';
import { useLanguage } from '../locales/language';

// Files for staff: My files, Shared with me, client folders, team folders, and (Administrators) the
// files of deleted accounts. The open place or folder is in the address, so a link opens the same spot.
export default function FilesPage() {
  const { t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const folder = params.get('folder') || '';
  const place = folder ? '' : params.get('place') || 'mine';
  const open = (location) => setParams(location.folder ? { folder: location.folder } : { place: location.place });

  return (
    <div className="space-y-6">
      <PageHeader title={t('Files')}
        subtitle={t('Your files, team folders and client folders. Share them with colleagues or clients.')} />
      <FileBrowser place={place} folder={folder} onOpen={open} />
    </div>
  );
}
