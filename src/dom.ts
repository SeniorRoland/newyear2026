type Props = { class?: string; text?: string; type?: string; label?: string };

/** Creates an element; user text only ever goes through textContent. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Props = {}, ...children: Node[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props.class) node.className = props.class;
  if (props.text !== undefined) node.textContent = props.text;
  if (props.type) node.setAttribute('type', props.type);
  if (props.label) node.setAttribute('aria-label', props.label);
  node.append(...children);
  return node;
}

export function button(text: string, onClick: () => void, cls = 'btn') {
  const b = el('button', { class: cls, text, type: 'button' });
  b.addEventListener('click', onClick);
  return b;
}
