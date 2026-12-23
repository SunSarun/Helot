// Resolves true once copied. Without clipboard access it shows the text under `ask` to copy by hand.
export async function copyText(text, ask) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt(ask, text);
    return false;
  }
}
