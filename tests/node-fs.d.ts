// A minimal type declaration for the one Node function the file-reading tests use.
// It avoids installing the full @types/node package just for two tests.
declare module 'node:fs' {
  export function readFileSync(path: string): Uint8Array // no encoding: raw bytes
  export function readFileSync(path: string, encoding: 'utf8'): string // with an encoding: text
}
