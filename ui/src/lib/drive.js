import { requestWorkspace } from './workspaceApi';

// Files (GET /api/drive): a place such as My files, Shared with me or a team folder, or one
// folder inside it. The server works out what the signed-in account may see and do.
export function drivePath({ place = 'mine', folder = '' } = {}) {
  return `/drive?${new URLSearchParams(folder ? { folder } : { place })}`;
}

const item = (id) => `/drive/items/${encodeURIComponent(id)}`;

export const driveApi = {
  createFolder: (name, where) => requestWorkspace('/drive/folders', 'POST', { name, ...where }),
  addFile: (uploadId, where) => requestWorkspace('/drive/files', 'POST', { uploadId, ...where }),
  rename: (id, name) => requestWorkspace(item(id), 'PATCH', { name }),
  remove: (id) => requestWorkspace(`${item(id)}/delete`, 'POST'),
  shares: (id) => requestWorkspace(`${item(id)}/shares`),
  saveShares: (id, shares) => requestWorkspace(`${item(id)}/shares`, 'PUT', { shares }),
  targets: () => requestWorkspace('/drive/share-targets'),
};

export const downloadPath = (id) => `${item(id)}/download`;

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
