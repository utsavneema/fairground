import { sha256 } from '@noble/hashes/sha2.js'
import { hmac } from '@noble/hashes/hmac.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'

// Everything hashes UTF-8 strings so results can be checked with `echo -n <seed> | sha256sum`.
export const sha256Hex = (text) => bytesToHex(sha256(utf8ToBytes(text)))

export const hmacSha256Hex = (key, message) => bytesToHex(hmac(sha256, utf8ToBytes(key), utf8ToBytes(message)))

export const TWO_POW_52 = 2 ** 52

// The first 52 bits of a hex digest as a float in [0, 1). 52 bits fit exactly in a double.
export const unitFromHex = (hex) => parseInt(hex.slice(0, 13), 16) / TWO_POW_52

export const randomHex = (bytes = 32) => {
  const buffer = new Uint8Array(bytes)
  globalThis.crypto.getRandomValues(buffer)
  return bytesToHex(buffer)
}
