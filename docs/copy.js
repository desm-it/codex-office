const button = document.getElementById('copy');
const instructions = document.getElementById('prompt');
const result = document.getElementById('status');
let reset;

button.hidden = false;
button.addEventListener('click', async () => {
  clearTimeout(reset);
  try {
    await navigator.clipboard.writeText(instructions.textContent);
    result.textContent = 'Copied!';
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(instructions);
    result.textContent = 'Selected. Press ⌘C to copy.';
  }
  reset = setTimeout(() => { result.textContent = ''; }, 4500);
});
