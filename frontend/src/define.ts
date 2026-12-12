/**
 * `@customElement` that tolerates a second copy of the bundle on the same page.
 *
 * A browser tab that stays open across an update keeps the old modules; when Home Assistant
 * then imports the new entry, the same tag names would be defined twice and the panel would
 * stop with "has already been used with this registry". The first definition stays until the
 * page reloads, which is what Home Assistant's own frontend does on update as well.
 */
export const customElement =
  (tagName: string) =>
  (target: CustomElementConstructor): void => {
    if (!customElements.get(tagName)) customElements.define(tagName, target);
  };
