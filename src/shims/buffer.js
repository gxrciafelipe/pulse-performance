/**
 * Minimal shim for Node's `buffer` module.
 * Required because react-native-svg's fetchData.ts imports `buffer`,
 * but we only use inline SVGs — remote SVG fetching is not needed.
 */
export class Buffer {
  static isBuffer() { return false; }
  static from() { return new Buffer(); }
  static alloc() { return new Buffer(); }
}

export default { Buffer };
