export class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

export const pointer = (type: string, x: number, y: number, pointerType = "mouse"): PointerEvent =>
  new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, pointerType, button: 0, bubbles: true, composed: true, cancelable: true });
