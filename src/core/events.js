/**
 * Synchronous event bus. Systems emit; UI, audio and other systems subscribe.
 * Handlers may unsubscribe while an event is being delivered.
 */

/** @typedef {(payload: any, type: string) => void} Handler */

export class EventBus {
  /** An empty bus. */
  constructor() {
    /** @type {Map<string, Handler[]>} */
    this._handlers = new Map();
  }

  /**
   * Subscribe to an event type.
   * @param {string} type
   * @param {Handler} fn
   * @returns {() => void} call to unsubscribe
   */
  on(type, fn) {
    const list = this._handlers.get(type);
    this._handlers.set(type, list ? list.concat([fn]) : [fn]);
    return () => this.off(type, fn);
  }

  /**
   * Subscribe for a single delivery.
   * @param {string} type
   * @param {Handler} fn
   * @returns {() => void}
   */
  once(type, fn) {
    const off = this.on(type, (p, t) => { off(); fn(p, t); });
    return off;
  }

  /**
   * Remove a handler.
   * @param {string} type
   * @param {Handler} fn
   * @returns {void}
   */
  off(type, fn) {
    const list = this._handlers.get(type);
    if (!list) return;
    const next = list.filter((h) => h !== fn);
    if (next.length) this._handlers.set(type, next);
    else this._handlers.delete(type);
  }

  /**
   * Deliver an event to every handler, in subscription order.
   * @param {string} type
   * @param {any} [payload]
   * @returns {void}
   */
  emit(type, payload) {
    const list = this._handlers.get(type);
    if (!list) return;
    for (let i = 0; i < list.length; i++) list[i](payload, type);
  }

  /**
   * Number of handlers for a type (for tests and debug).
   * @param {string} type
   * @returns {number}
   */
  count(type) {
    const list = this._handlers.get(type);
    return list ? list.length : 0;
  }

  /**
   * Remove every handler.
   * @returns {void}
   */
  clear() {
    this._handlers.clear();
  }
}

/**
 * Create a new event bus.
 * @returns {EventBus}
 */
export function createBus() {
  return new EventBus();
}
