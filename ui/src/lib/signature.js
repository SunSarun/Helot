// A signature being added to a PDF: null for an unsigned PDF, otherwise `kept` (use the one saved on
// the account) or `image` (just drawn or uploaded, base64), a `title`, and `save` to keep it.
export const NEW_SIGNATURE = { kept: false, image: '', title: '', save: false };

export const signatureReady = (signature) => !signature || signature.kept || Boolean(signature.image);

// What the server reads (crm/signatures.py): without an image it prints the kept signature.
export const signatureRequest = (signature) => (signature ? {
  signature: { title: signature.title.trim(), save: signature.save, ...(signature.kept ? {} : { image: signature.image }) },
} : {});
