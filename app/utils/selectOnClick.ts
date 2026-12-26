/**
 * Bind to `@mousedown` on a number input: the click that enters the field
 * selects its value, so typing replaces the 0 instead of sitting next to it.
 * Later clicks place the caret as usual, and Tab already selects by itself.
 */
export function selectOnClick(event: MouseEvent) {
  const input = event.currentTarget as HTMLInputElement
  if (document.activeElement === input) return

  // Selecting any earlier is undone when the browser places the caret.
  input.addEventListener('click', () => {
    // Keep a selection the user made by dragging.
    if (input.selectionStart === input.selectionEnd) input.select()
  }, { once: true })
}
