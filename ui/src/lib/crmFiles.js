export async function filePayload(file) {
  if (!file) return {};
  if (!file.size || file.size > 10 * 1024 * 1024) {
    throw new Error('Choose a file between 1 byte and 10 MB.');
  }
  const fileData = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.readAsDataURL(file);
  });
  return { fileName: file.name, fileData };
}

export function downloadFile({ fileData, fileName }) {
  const bytes = Uint8Array.from(atob(fileData), (character) => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
