export const byId = (id) => document.getElementById(id);

export const all = (selector) => [...document.querySelectorAll(selector)];

export function setPressed(element, isPressed) {
  element.classList.toggle("on", isPressed);
}
