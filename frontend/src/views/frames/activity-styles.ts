/** Styles of the automation examples at the end of the Activity page (a closed disclosure with YAML and a copy button). */
import { css } from "lit";

export const automationStyles = css`
  /* developer reference, not part of the daily log: one closed disclosure at the very end; the
       shell's column owns the page end, so no bottom padding of its own */
  .auto {
    margin-top: var(--af-space-12);
  }
  .auto p {
    margin: 0 0 var(--af-space-5);
    font: var(--af-type-meta);
    color: var(--af-text-2);
  }
  .examples {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--af-space-5);
  }
  .example-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--af-space-3);
    margin-bottom: var(--af-space-2);
  }
  .example h3 {
    margin: 0;
    font: var(--af-type-sub);
  }
  .code {
    background: var(--af-surface-sunken);
    border-radius: var(--af-radius-sm);
  }
  pre {
    margin: 0;
    padding: var(--af-space-4);
    overflow-x: auto;
    font: var(--af-type-code);
    color: var(--af-text);
    tab-size: 2;
  }
  .copy {
    display: flex;
    align-items: center;
    gap: var(--af-space-1);
    font: var(--af-type-meta);
    color: var(--af-success-text);
  }
  .copy .done {
    opacity: 0;
    transform: translateX(var(--af-shift-menu));
    transition:
      opacity var(--af-dur-fast) var(--af-ease-out),
      transform var(--af-dur-fast) var(--af-ease-out);
    pointer-events: none;
  }
  .copy .done.on {
    opacity: 1;
    transform: none;
  }
`;
