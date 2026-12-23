import { requestWorkspace } from './workspaceApi';

// Files (GET /api/drive): a place such as My files, Shared with me or a team folder, or one
// folder inside it. The server works out what the signed-in account may see and do.
export function drivePath({ place = 'mine', folder = '' } = {}) {
  return `/drive?${new URLSearchParams(folder ? { folder } : { place })}`;
}

// A file's or folder's API path. A file's share link is at `${itemPath(id)}/link`.
export const itemPath = (id) => `/drive/items/${encodeURIComponent(id)}`;

export const driveApi = {
  createFolder: (name, where) => requestWorkspace('/drive/folders', 'POST', { name, ...where }),
  addFile: (uploadId, where) => requestWorkspace('/drive/files', 'POST', { uploadId, ...where }),
  rename: (id, name) => requestWorkspace(itemPath(id), 'PATCH', { name }),
  // An invoice or receipt leaves Files at its own address.
  remove: (row) => requestWorkspace(`${row.billing ? `/drive/billing/${encodeURIComponent(row.id)}` : itemPath(row.id)}/delete`, 'POST'),
  shares: (id) => requestWorkspace(`${itemPath(id)}/shares`),
  saveShares: (id, shares) => requestWorkspace(`${itemPath(id)}/shares`, 'PUT', { shares }),
  targets: () => requestWorkspace('/drive/share-targets'),
};

export const downloadPath = (id) => `${itemPath(id)}/download`;

// Where a new file or folder goes: inside the open folder, or at the top of the open place.
export const whereFor = (listing) => (listing.folderId ? { parentId: listing.folderId } : { place: listing.place });

const KINDS = [
  ['image', /\.(png|jpe?g|gif|webp|bmp|avif|heic|svg|tiff?)$/i],
  ['sheet', /\.(xlsx?|csv|ods|numbers)$/i],
  ['archive', /\.(zip|rar|7z|tar|gz|tgz)$/i],
  ['text', /\.(pdf|docx?|odt|rtf|txt|md|pptx?|key)$/i],
];

export function fileKind(name) {
  return KINDS.find(([, pattern]) => pattern.test(name || ''))?.[0] || 'file';
}

// How a share reads in lists: "Agents · can edit", "Lantern Supply · view only".
export const ACCESS_LABEL = { view: 'Can view', edit: 'Can edit' };
