import { useLayoutEffect, useSyncExternalStore } from 'react';

// The upload in progress, kept outside React state so that a progress tick re-renders only the bars
// that show it. (Held in CrmContext, every tick re-rendered the whole workspace, which made bars stutter.)
//
// An upload goes to a `target`: the record or form its files are for. A spot on screen for that target
// shows the progress in place (useUploadSpot); the card with the toasts shows any upload whose spot is
// not on screen (useUnspottedUpload).

// An ended upload stays this long, marked `ended`, so its bar can close smoothly.
const CLOSE_MS = 240;

let current = null; // { id, target, name, index, count, percent, ended, endedInPlace }
const spots = new Map(); // target → how many spots for it are on screen
const listeners = new Set();
let nextId = 0;
let closing = 0;

function publish(upload) {
  current = upload;
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Starts the progress for `files` going to `target`. Call step(file) just before sending each file,
// in order: it returns that file's progress callback (0 to 1). The percent counts bytes across all the
// files, so the bar fills once however many there are, and it stays up between files. end() closes it.
export function startUpload(target, files) {
  const id = ++nextId;
  const total = files.reduce((sum, file) => sum + (file?.size || 0), 0) || 1;
  let sent = 0;
  let index = -1;
  return {
    step(file) {
      const before = sent;
      const size = file?.size || 0;
      sent += size;
      index += 1;
      const percent = (share) => Math.min(100, Math.floor(((before + share * size) / total) * 100));
      clearTimeout(closing);
      publish({ id, target, name: file?.name || '', index, count: files.length, percent: percent(0), ended: false });
      return (share) => {
        if (current?.id !== id || current.ended) return;
        const next = percent(share);
        // Browsers report progress many times a second; only a new whole percent is worth a render.
        if (next !== current.percent) publish({ ...current, percent: next });
      };
    },
    end() {
      if (current?.id !== id || current.ended) return;
      // An upload that ended in its spot never moves to the card, even if the spot goes first (a window closing).
      publish({ ...current, ended: true, endedInPlace: Boolean(spots.get(target)) });
      closing = setTimeout(() => {
        if (current?.id === id) publish(null);
      }, CLOSE_MS);
    },
  };
}

// For a component that shows uploads to `target` in place: while it is mounted the card in the corner
// leaves them to it. Returns the upload going to `target`, or null.
export function useUploadSpot(target) {
  useLayoutEffect(() => {
    if (!target) return undefined;
    spots.set(target, (spots.get(target) || 0) + 1);
    publish(current);
    return () => {
      const left = (spots.get(target) || 1) - 1;
      if (left) spots.set(target, left);
      else spots.delete(target);
      publish(current);
    };
  }, [target]);
  return useSyncExternalStore(subscribe, () => (target && current?.target === target ? current : null));
}

// The upload for the card in the corner: one whose own spot is not on screen.
export function useUnspottedUpload() {
  return useSyncExternalStore(subscribe, () => (current && !current.endedInPlace && !spots.get(current.target) ? current : null));
}
