import SelectableList, { RowCheck } from '../ui/SelectableList';
import { useRef, useState } from 'react';
import {
  AlertTriangle, Building2, ChevronRight, Contact, Download, Eye, File, FileArchive, FileImage, FileSpreadsheet, FileText,
  Folder, FolderLock, FolderPlus, Inbox, Link2, Pencil, ReceiptText, Share2, Upload, UserRoundX, Users, UsersRound,
} from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { downloadFile, filePayload, looksLikeImage, MAX_PREVIEW_BYTES } from '../../lib/crmFiles';
import { dateKey, dateLabel, timestampKey } from '../../lib/dates';
import { ACCESS_LABEL, downloadPath, driveApi, drivePath, fileKind, itemPath, whereFor } from '../../lib/drive';
import { savedDocument } from '../../lib/billingDocuments';
import { billingFileOptions, fileTypeOptions } from '../../lib/listFilters';
import { startUpload } from '../../lib/uploadProgress';
import { useImage } from '../../lib/useImage';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { useLanguage } from '../../locales/language';
import DocumentTools from '../billing/DocumentTools';
import DeleteAction from '../ui/DeleteAction';
import { FilterSelect, Modal, PrimaryButton, SearchInput, SecondaryButton } from '../ui/Primitives';
import { UploadSpot } from '../ui/UploadProgress';
import { BillingFileActions, BillingFileChips, BillingFileMeta } from './BillingFile';
import { LinkButtons, LinkChip } from './FileLink';
import ShareDialog from './ShareDialog';

const FILE_ICONS = { image: FileImage, sheet: FileSpreadsheet, archive: FileArchive, text: FileText, file: File };
const ICON_BUTTON = 'grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-surface text-body transition-colors hover:bg-canvas hover:text-ink cursor-pointer';
const placeIcon = (place) => (place.id === 'mine' ? FolderLock : place.id === 'shared' ? Share2 : place.id === 'links' ? Link2 : place.id === 'clients'
  ? Contact : place.id === 'billing' ? ReceiptText : place.id === 'team' ? Building2 : place.formerMember ? UserRoundX : UsersRound);
// What a client sent us comes from its checklist and messages, so it downloads from its own address.
const fileUrl = (item) => item.download || downloadPath(item.id);
const isClientPlace = (place) => /^(client|sent|billing):/.test(place || '');

function When({ value }) {
  const { formatDate } = useLanguage();
  // Older checklist uploads carry a date such as "12 Dec 2026" instead of a timestamp.
  const key = value?.includes('T') ? timestampKey(value) : dateKey(value);
  return key ? <time dateTime={key}>{formatDate(key, true, dateLabel(key))}</time> : null;
}

function NameDialog({ title, initial = '', submitLabel, onClose, onSubmit }) {
  const { t } = useLanguage();
  const [name, setName] = useState(initial);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      await onSubmit(name.trim());
    } catch (failure) {
      setError(failure.message);
      setSaving(false);
    }
  }

  // A file's name is selected without its extension, so typing keeps ".pdf".
  const selectName = (event) => {
    const dot = initial.lastIndexOf('.');
    event.target.setSelectionRange(0, dot > 0 ? dot : event.target.value.length);
  };

  return (
    <Modal open onClose={onClose} title={title}>
      <form onSubmit={submit}>
        <label htmlFor="drive-name" className="mb-1.5 block text-xs font-semibold text-body">{t('Name')}</label>
        <input id="drive-name" maxLength={255} value={name} onChange={(event) => setName(event.target.value)} onFocus={selectName}
          className="w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none focus:border-brand-border/40 focus:bg-surface" />
        {error && <p role="alert" className="mt-2 text-sm font-semibold text-danger">{t(error)}</p>}
        <div className="mt-5 flex justify-end gap-2.5">
          <SecondaryButton onClick={onClose}>{t('Cancel')}</SecondaryButton>
          <PrimaryButton type="submit" disabled={!name.trim() || saving}>{submitLabel}</PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

function ImagePreview({ item, onClose }) {
  const { t } = useLanguage();
  const source = fileUrl(item);
  const state = useImage(source);

  return (
    <Modal open onClose={onClose} maxWidth="max-w-3xl" title={item.name} subtitle={item.size}>
      {state.url && <img src={state.url} alt={item.name} className="mx-auto max-h-[65vh] w-auto rounded-xl object-contain" />}
      {state.failed && <p className="text-sm text-muted">{t('This file cannot be previewed. Download it instead.')}</p>}
      {!state.url && !state.failed && <p role="status" className="py-8 text-center text-sm text-muted">{t('Loading preview…')}</p>}
      <div className="mt-5 flex justify-end gap-2.5">
        <SecondaryButton onClick={onClose}>{t('Close')}</SecondaryButton>
        <PrimaryButton onClick={() => downloadFile(source)}><Download size={15} aria-hidden="true" />{t('Download')}</PrimaryButton>
      </div>
    </Modal>
  );
}

function Places({ places, current, onOpen }) {
  const { t } = useLanguage();
  // A client's folder, what the client sent, and its invoices and receipts belong under Clients.
  const selected = isClientPlace(current) ? 'clients' : current;
  const groups = [
    ['', places.filter((place) => !place.team && !place.formerMember)],
    ['Team folders', places.filter((place) => place.team)],
    ['Former members', places.filter((place) => place.formerMember)],
  ].filter(([, items]) => items.length);
  return (
    <>
      <label className="block lg:hidden">
        <span className="sr-only">{t('Choose a place')}</span>
        <select value={selected} onChange={(event) => onOpen({ place: event.target.value })}
          className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm font-semibold text-ink">
          {groups.map(([heading, items]) => (
            <optgroup key={heading || 'main'} label={heading ? t(heading) : t('Files')}>
              {items.map((place) => <option key={place.id} value={place.id}>{t(place.label)}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <nav aria-label={t('File places')} className="hidden space-y-4 lg:block">
        {groups.map(([heading, items]) => (
          <div key={heading || 'main'} className="space-y-0.5">
            {heading && <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">{t(heading)}</p>}
            {items.map((place) => {
              const Icon = placeIcon(place);
              const active = selected === place.id;
              return (
                <button key={place.id} type="button" onClick={() => onOpen({ place: place.id })} aria-current={active ? 'page' : undefined}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors cursor-pointer ${active
                    ? 'bg-brand-soft font-semibold text-brand-text' : 'text-body hover:bg-canvas hover:text-ink'}`}>
                  <Icon size={16} aria-hidden="true" className="shrink-0" />
                  <span className="truncate">{t(place.label)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </>
  );
}

// Who else has an item, and whether it has a share link.
function FileChips({ item }) {
  const { t } = useLanguage();
  const { sharedWith: shares, link } = item;
  if (!shares?.length && !link) return null;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-1" aria-label={t('Shared with')}>
      <LinkChip link={link} />
      {shares.map((share) => (
        <span key={`${share.type}:${share.id}`} className={`inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${share.type === 'client'
          ? 'bg-warning-soft text-warning' : 'bg-brand-soft text-brand-text'}`}>
          <Users size={11} aria-hidden="true" className="shrink-0" />
          <span className="truncate">{t(share.label)}{share.access === 'edit' ? ` · ${t('can edit')}` : ''}</span>
        </span>
      ))}
    </p>
  );
}

// One place or folder of Files. Staff see their places on the side; the client portal shows only
// what was shared with the company, to open and download.
export default function FileBrowser({ place = 'mine', folder = '', onOpen, portal = false }) {
  const { t } = useLanguage();
  const { notify, refresh } = useCrm();
  const here = folder ? `folder:${folder}` : `place:${place}`;
  // Moving to another place or folder keeps the current one on screen until the new one arrives, so the
  // places and the list never blank out in between.
  const { data, error, loading, stale, reload } = useWorkspaceData(drivePath({ place, folder }), { keepPrevious: true, live: true });
  const [filter, setFilter] = useState({ at: '', text: '', type: '' });
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const picker = useRef(null);
  // The search and type start over in every folder.
  const { text: search, type } = filter.at === here ? filter : { text: '', type: '' };
  const listing = data;

  const fail = (failure) => {
    if (failure.status === 401) refresh();
    notify(failure.message, 'error');
  };

  // Files go one after another under one bar that fills once for all of them (lib/uploadProgress.js).
  async function uploadFiles(fileList) {
    const picked = [...(fileList || [])];
    if (!picked.length || !listing?.canEdit || busy) return;
    const where = whereFor(listing);
    const progress = startUpload('drive', picked);
    setBusy(true);
    let done = 0;
    try {
      for (const file of picked) {
        const { uploadId } = await filePayload(file, progress.step(file));
        await driveApi.addFile(uploadId, where);
        done += 1;
      }
      notify(done === 1 ? 'File uploaded.' : t`${done} files uploaded.`);
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
      if (done) reload();
      progress.end();
    }
  }

  const remove = async (item) => {
    try {
      await driveApi.remove(item);
    } catch (failure) {
      if (failure.status === 401) refresh();
      throw failure;
    }
    notify(item.billing ? 'Removed from Files.' : item.kind === 'folder' ? 'Folder deleted.' : 'File deleted.');
    reload();
    return true;
  };

  const previewable = (item) => item.kind === 'file' && looksLikeImage(item.name) && item.bytes <= MAX_PREVIEW_BYTES;
  const open = (item) => {
    if (item.place) onOpen({ place: item.place });
    else if (item.kind === 'folder') onOpen({ folder: item.id });
    else if (previewable(item)) setDialog({ type: 'preview', item });
    else downloadFile(fileUrl(item));
  };
  // "Sent by the client" and "Invoices and receipts" are names the app gives, so they follow the reader's language.
  const nameOf = (item) => (item.translate ? t(item.name) : item.name);

  const query = search.trim().toLowerCase();
  const billing = /^billing(:|$)/.test(listing?.place || '');
  const linkPlace = listing?.place === 'links' && !listing.folderId;
  const types = (billing ? billingFileOptions : fileTypeOptions)(listing?.items ?? []);
  const typeFilter = types.find((option) => option.value === type);
  const items = (listing?.items ?? []).filter((item) => (!query || `${nameOf(item)} ${item.billing?.clientName || ''}`.toLowerCase().includes(query)) && (!typeFilter || typeFilter.test(item)));
  // A place chosen on the side shows as chosen at once, before its files arrive.
  const current = stale && !folder ? place : listing?.place || (folder ? '' : place);
  const atTop = listing && !listing.folderId;
  const team = listing?.places.find((entry) => entry.id === listing.place);
  const company = listing?.path.find((crumb) => crumb.place?.startsWith('client:'))?.label || '';
  const hint = !atTop ? '' : portal ? t('Files and folders our team shared with your company. Open or download them any time.')
    : listing.place === 'mine' ? t('Only you can see these until you share them.')
      : listing.place === 'shared' ? t('Files and folders other people shared with you.')
        : linkPlace ? t('Anyone with the link can open these until the link expires. The newest link is on top.')
        : billing ? t('Invoices and receipts that were exported or shared. The PDF and its link always show the latest details. Only billing staff see this list.')
        : listing.place === 'clients' ? t('A folder for each client you work with. Each client can open and download what is in its folder.')
          : listing.place.startsWith('client:') ? t`Everyone who works with ${company} can add files here.`
            : listing.place.startsWith('sent:') ? t`What ${company} sent us through the portal. Read only.`
              : team?.formerMember ? t('Files left by a deleted account. Only Administrators can see them.')
                : listing.place === 'team' ? t('Everyone on the team can see and add files here.')
                  : t`${t(team?.label || '')} can see and add files here.`;
  const empty = query ? t('No files or folders match your search.')
    : portal ? t('Nothing has been shared with your company yet.')
      : listing?.place === 'shared' && atTop ? t('Nothing has been shared with you yet.')
        : linkPlace ? t('Nothing is shared by link. Choose Share link on a file to make one.')
        : billing ? t('Download, sign or share an invoice or receipt in Billing and it appears here.')
        : listing?.place === 'clients' ? t('You are not working with any clients yet.')
          : listing?.place?.startsWith('sent:') ? t('Nothing from this client yet.')
            : listing?.canEdit ? t('This folder is empty. Upload files or create a folder.') : t('This folder is empty.');
  const clients = (listing?.sharedWith ?? []).filter((share) => share.type === 'client');

  const browser = (
    <div className="min-w-0 space-y-4">
      {listing && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            {/* The portal's section heading already names the top level. */}
            {(!portal || listing.path.length > 1) && <nav aria-label={t('Folder path')}>
              <ol className="flex flex-wrap items-center gap-1 text-[15px]">
                {listing.path.map((crumb, index) => {
                  const last = index === listing.path.length - 1;
                  const label = crumb.id ? crumb.name : crumb.plain ? crumb.label : t(crumb.label);
                  return (
                    <li key={crumb.id || crumb.place} className="flex min-w-0 items-center gap-1">
                      {index > 0 && <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-faint" />}
                      {last ? <span aria-current="page" className="font-semibold text-ink [overflow-wrap:anywhere]">{label}</span> : (
                        <button type="button" onClick={() => onOpen(crumb.id ? { folder: crumb.id } : { place: crumb.place })}
                          className="font-semibold text-muted hover:text-brand-text hover:underline [overflow-wrap:anywhere] cursor-pointer">{label}</button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </nav>}
            {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {listing.canEdit && !portal && (
              <>
                <SecondaryButton onClick={() => setDialog({ type: 'folder' })} disabled={busy}><FolderPlus size={15} aria-hidden="true" />{t('New folder')}</SecondaryButton>
                <PrimaryButton onClick={() => picker.current?.click()} disabled={busy}><Upload size={15} aria-hidden="true" />{t('Upload files')}</PrimaryButton>
                <input ref={picker} type="file" multiple hidden onChange={(event) => { uploadFiles(event.target.files); event.target.value = ''; }} />
              </>
            )}
          </div>
        </div>
      )}

      {listing && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <SearchInput value={search} onChange={(text) => setFilter({ at: here, text, type })} placeholder={t('Search this folder')} className="w-full sm:w-52" />
          {types.length > 0 && <FilterSelect label="Type" value={typeFilter ? type : ''} onChange={(value) => setFilter({ at: here, text: search, type: value })}
            options={[{ value: '', label: 'All types' }, ...types]} className="w-full sm:w-40" />}
        </div>
      )}

      {listing && listing.sharedWith.length > 0 && (
        <div className={`flex gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${clients.length
          ? 'border-warning-line bg-warning-softer text-warning-strong' : 'border-line bg-canvas text-body'}`}>
          {clients.length ? <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" /> : <Users size={15} className="mt-0.5 shrink-0" aria-hidden="true" />}
          <p>
            {t('This folder is shared with')}{' '}
            <span className="font-semibold">{listing.sharedWith.map((share) => `${t(share.label)} (${t(ACCESS_LABEL[share.access])})`).join(', ')}</span>.
            {clients.length > 0 && ` ${t('Client companies can open and download everything in it, including files added later.')}`}
          </p>
        </div>
      )}

      <UploadSpot target="drive" className="mb-0" innerClassName="pb-4" />

      <section aria-label={t('Files and folders')} aria-busy={loading || busy} data-stale={stale || undefined}
        onDragOver={(event) => {
          if (!listing?.canEdit || portal || !event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
        onDrop={(event) => {
          if (!listing?.canEdit || portal) return;
          event.preventDefault();
          setDragging(false);
          uploadFiles(event.dataTransfer.files);
        }}
        className={`files-list overflow-hidden rounded-2xl border bg-surface shadow-card ${dragging ? 'border-brand-border ring-2 ring-brand-border/30' : 'border-line'}`}>
        {loading && !listing && <p role="status" className="px-5 py-10 text-center text-sm text-muted">{t('Loading files…')}</p>}
        {error && !listing && (
          <div role="alert" className="px-5 py-10 text-center text-sm text-muted">
            <p>{error.status === 404 ? t('This folder is not available. It may have been deleted, or it is not shared with you.') : t('Files could not be loaded.')}</p>
            <div className="mt-3 flex justify-center gap-2">
              {error.status === 404
                ? <SecondaryButton onClick={() => onOpen({ place: portal ? 'shared' : 'mine' })}>{portal ? t('Back to shared files') : t('Back to My files')}</SecondaryButton>
                : <SecondaryButton onClick={reload}>{t('Try again')}</SecondaryButton>}
            </div>
          </div>
        )}
        {listing && items.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-muted">
            {empty}
            {listing.canEdit && !portal && !query && <span className="mt-1 block text-xs">{t('You can also drop files here.')}</span>}
          </p>
        )}
        {items.length > 0 && (
          <SelectableList off={portal} rows={items} kind={linkPlace ? 'file-links' : 'drive'} reload={reload} describe={r => nameOf(r)}
            tools={billing ? (selected) => <DocumentTools documents={selected.map(savedDocument)} onChange={reload} /> : undefined}>
            <ul className="divide-y divide-line-soft">
              {items.map((item) => {
                const Icon = item.client ? Building2 : item.sent ? Inbox : item.place?.startsWith('billing:') ? ReceiptText : item.kind === 'folder' ? Folder : FILE_ICONS[fileKind(item.name)];
                const count = item.itemCount === 1 ? t('1 item') : t`${item.itemCount} items`;
                const meta = item.client ? `${item.code} · ${count}` : item.kind === 'folder' ? count : item.size;
                const link = item.billing ? item.billing.link : item.link;
                const when = linkPlace && link ? link.createdAt : item.sharedBy ? item.sharedAt : item.updatedAt;
                return (
                  <li key={item.id} className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-inset sm:flex-row sm:items-center sm:px-5">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <RowCheck row={item} />
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${item.kind === 'folder' ? 'bg-brand-soft text-brand-text' : 'bg-tint text-body'}`}>
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <button type="button" onClick={() => open(item)}
                          className="max-w-full text-left text-sm font-semibold text-ink hover:text-brand-text hover:underline [overflow-wrap:anywhere] cursor-pointer">
                          {nameOf(item)}
                        </button>
                        <p className="text-xs text-muted">
                          {item.billing ? <BillingFileMeta billing={item.billing} client={linkPlace || listing.place === 'billing'} /> : meta}
                          {linkPlace ? <> · {t('Shared by link')} <When value={when} /></> : item.billing ? <> · {t('Exported or shared')} <When value={when} /></> : <>
                          {item.source && <> · {item.source === 'document' ? t`For ${t(item.title)} · ${t(item.serviceName)}` : t('Sent in Messages')}</>}
                          {item.sharedBy ? <> · {t`Shared by ${item.sharedBy}`}</>
                            : item.addedBy && <> · {item.source ? t`Sent by ${item.addedBy}` : t`Added by ${item.addedBy}`}</>}
                          {when && <> · <When value={when} /></>}
                          </>}
                        </p>
                        {item.billing ? <BillingFileChips billing={item.billing} /> : !portal && <FileChips item={item} />}
                      </div>
                    </div>
                    {item.billing ? <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <BillingFileActions item={item} button={ICON_BUTTON} onChange={reload} onRemove={() => remove(item)} />
                    </div> : <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {item.kind === 'file' && item.canShare && !portal && (
                        <LinkButtons kind="file" link={item.link} name={item.name} basePath={itemPath(item.id)} button={ICON_BUTTON} onChange={reload} />
                      )}
                      {previewable(item) && (
                        <button type="button" className={ICON_BUTTON} onClick={() => setDialog({ type: 'preview', item })}
                          aria-label={t`Preview ${item.name}`} title={t('Preview')}><Eye size={15} aria-hidden="true" /></button>
                      )}
                      {item.kind === 'file' && (
                        <button type="button" className={ICON_BUTTON} onClick={() => downloadFile(fileUrl(item))}
                          aria-label={t`Download ${item.name}`} title={t('Download')}><Download size={15} aria-hidden="true" /></button>
                      )}
                      {item.canShare && !portal && (
                        <button type="button" className={ICON_BUTTON} onClick={() => setDialog({ type: 'share', item })}
                          aria-label={t`Share ${item.name}`} title={t('Share with people')}><Share2 size={15} aria-hidden="true" /></button>
                      )}
                      {item.canManage && !portal && (
                        <>
                          <button type="button" className={ICON_BUTTON} onClick={() => setDialog({ type: 'rename', item })}
                            aria-label={t`Rename ${item.name}`} title={t('Rename')}><Pencil size={15} aria-hidden="true" /></button>
                          <DeleteAction compact name={item.name} onDelete={() => remove(item)}
                            message={item.kind === 'folder'
                              ? t('The folder and everything in it disappear for everyone it is shared with. The data stays in our records.')
                              : item.link ? t('The file disappears for everyone it is shared with, and its link stops working. The data stays in our records.')
                                : t('The file disappears for everyone it is shared with. The data stays in our records.')} />
                        </>
                      )}
                    </div>}
                  </li>
                );
              })}
            </ul>
          </SelectableList>
        )}
      </section>

      {dialog?.type === 'folder' && (
        <NameDialog title={t('New folder')} submitLabel={t('Create folder')} onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            try {
              await driveApi.createFolder(name, whereFor(listing));
            } catch (failure) {
              if (failure.status === 401) refresh();
              throw failure;
            }
            setDialog(null);
            notify('Folder created.');
            reload();
          }} />
      )}
      {dialog?.type === 'rename' && (
        <NameDialog title={dialog.item.kind === 'folder' ? t('Rename folder') : t('Rename file')} initial={dialog.item.name} submitLabel={t('Save')}
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            try {
              await driveApi.rename(dialog.item.id, name);
            } catch (failure) {
              if (failure.status === 401) refresh();
              throw failure;
            }
            setDialog(null);
            notify('Name saved.');
            reload();
          }} />
      )}
      {dialog?.type === 'share' && <ShareDialog item={dialog.item} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); reload(); }} />}
      {dialog?.type === 'preview' && <ImagePreview item={dialog.item} onClose={() => setDialog(null)} />}
    </div>
  );

  if (portal) return browser;
  return (
    <div className="grid gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <div>{listing ? <Places places={listing.places} current={current} onOpen={onOpen} /> : null}</div>
      {browser}
    </div>
  );
}
