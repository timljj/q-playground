// The built-in q error codes. An undefined variable `x` raises the error 'x,
// so a code may also be any variable name (hence `| string`).
export type QErrorCode = 'type' | 'length' | 'rank' | 'parse' | 'domain' | 'nyi' | 'wsfull' | 'limit'

// Every runtime problem in the interpreter is thrown as a QError so the
// runner can catch it and show it the way q does (a quote followed by the code).
export class QError extends Error {
  readonly code: QErrorCode | string
  readonly detail?: string // an optional plain-language explanation shown after the code

  constructor(code: QErrorCode | string, detail?: string) {
    super(code) // the Error message is just the code
    this.name = 'QError'
    this.code = code
    this.detail = detail
  }

  // q prints errors as 'code, for example 'type.
  override toString(): string {
    return `'${this.code}`
  }
}
