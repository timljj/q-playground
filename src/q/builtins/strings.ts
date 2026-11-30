import { QError } from '../errors'
import {
  bool, bools, char, count, dict, fromItems, isAtom, list, long, longs, str, sym, syms, toItems, vec,
  type BuiltinTable, type QValue,
} from '../values'

// The text of a string argument: a char vector or a single char atom.
function textOf(x: QValue): string {
  if (isAtom(x) && x.type === 'char') return x.value as string
  if (x.tag === 'vector' && x.type === 'char') return x.items.join('')
  throw new QError('type')
}

// Apply a text function to a char vector, a symbol (atom or vector), or a list of those.
function mapText(x: QValue, f: (text: string) => string): QValue {
  if (isAtom(x) && x.type === 'symbol') return sym(f(x.value as string))
  if (isAtom(x) && x.type === 'char') {
    const result = f(x.value as string)
    return result.length === 1 ? char(result) : str(result)
  }
  if (x.tag === 'vector' && x.type === 'char') return str(f(x.items.join('')))
  if (x.tag === 'vector' && x.type === 'symbol') return syms((x.items as string[]).map(f))
  if (x.tag === 'list') return fromItems(x.items.map((item) => mapText(item, f)))
  throw new QError('type')
}

// q's trim functions remove spaces only (not tabs or newlines).
const trimStart = (s: string): string => s.replace(/^ +/, '')
const trimEnd = (s: string): string => s.replace(/ +$/, '')

// ---------- like ----------

const escapeForRegex = (c: string): string => c.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')

// Turn a q pattern (? any char, * any run, [abc] [a-c] [^abc] a set of chars) into the text of a regular expression.
function patternBody(pattern: string): string {
  let body = ''
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]
    const close = c === '[' ? pattern.indexOf(']', i + 1) : -1
    if (c === '*') body += '.*'
    else if (c === '?') body += '.'
    else if (close > i) {
      // inside [] every character is literal, except a leading ^ (not) and a - between two chars (a range)
      const set = pattern.slice(i + 1, close)
      const negated = set.startsWith('^')
      const members = (negated ? set.slice(1) : set).replace(/[\\\]^]/g, '\\$&')
      body += `[${negated ? '^' : ''}${members}]`
      i = close
    } else body += escapeForRegex(c)
  }
  return body
}

// x like pattern: does the string (or symbol) match? A list of strings gives one answer each.
function like(x: QValue, pattern: QValue): QValue {
  if (x.tag === 'dict') return dict(x.keys, like(x.values, pattern)) // a dictionary keeps its keys
  const regex = new RegExp(`^${patternBody(textOf(pattern))}$`, 's') // the s flag lets . match newlines too
  const matchesText = (item: QValue): boolean => {
    if (isAtom(item) && item.type === 'symbol') return regex.test(item.value as string)
    return regex.test(textOf(item))
  }
  const isSingleString = (x.tag === 'vector' && x.type === 'char') || (isAtom(x) && (x.type === 'symbol' || x.type === 'char'))
  if (isSingleString) return bool(matchesText(x))
  if (x.tag === 'vector' && x.type === 'symbol') return bools(x.items.map((s) => (regex.test(s as string) ? 1 : 0)))
  if (x.tag === 'list') return bools(x.items.map((item) => (matchesText(item) ? 1 : 0)))
  throw new QError('type')
}

// x ss y: the positions where the pattern y (plain text, or with the ? * [] of like) matches inside x.
function substringPositions(x: QValue, y: QValue): QValue {
  const [text, wanted] = [textOf(x), textOf(y)]
  if (wanted === '') return longs([])
  const regex = new RegExp(patternBody(wanted), 'sy') // y is "sticky": it only matches at lastIndex
  const positions = Array.from(text, (_, i) => i).filter((at) => {
    regex.lastIndex = at // try to match starting exactly at this position
    return regex.test(text)
  })
  return longs(positions)
}

// ---------- sv and vs ----------

// The digits of a number (a long atom or vector) as plain numbers, or a type error.
function numbersOfLongs(x: QValue): number[] {
  if (isAtom(x) && x.type === 'long') return [x.value as number]
  if (x.tag === 'vector' && x.type === 'long') return x.items as number[]
  throw new QError('type')
}

// base sv digits: read the digits as a number in that base (10 sv 1 2 3 is 123). A vector of bases
// is mixed radix: 0 24 60 60 sv 2 3 5 7 is 183907 (the first base is not used).
// text sv strings: join the strings with the text between them.
function sv(separator: QValue, parts: QValue): QValue {
  if ((isAtom(separator) || separator.tag === 'vector') && separator.type === 'long') {
    const digits = numbersOfLongs(parts)
    const bases = isAtom(separator) ? digits.map(() => separator.value as number) : numbersOfLongs(separator)
    if (bases.length !== digits.length) throw new QError('length')
    return long(digits.reduce((total, digit, i) => total * bases[i] + digit, 0))
  }
  if (parts.tag !== 'list' && !(parts.tag === 'vector' && count(parts) === 0)) throw new QError('type')
  return str(toItems(parts).map(textOf).join(textOf(separator)))
}

// The digits of n written with the given radixes, last radix first: 24 60 60 vs 3805 is 1 3 25.
function mixedRadixDigits(radixes: number[], n: number): number[] {
  const digits = Array<number>(radixes.length)
  let rest = n
  for (let i = radixes.length - 1; i >= 0; i--) {
    digits[i] = ((rest % radixes[i]) + radixes[i]) % radixes[i]
    rest = Math.floor(rest / radixes[i])
  }
  return digits
}

// base vs n: the digits of n in that base (10 vs 123 is 1 2 3); a vector of radixes gives mixed radix.
// text vs string: split the string wherever the text occurs.
function vs(separator: QValue, whole: QValue): QValue {
  if (separator.tag === 'vector' && separator.type === 'long' && isAtom(whole) && whole.type === 'long') {
    return longs(mixedRadixDigits(separator.items as number[], whole.value as number))
  }
  if (isAtom(separator) && separator.type === 'long') {
    const base = separator.value as number
    if (!isAtom(whole) || whole.type !== 'long' || base < 2 || (whole.value as number) < 0) throw new QError('domain')
    const digits: number[] = []
    for (let n = whole.value as number; n > 0 || digits.length === 0; n = Math.floor(n / base)) digits.unshift(n % base)
    return longs(digits)
  }
  const piece = (text: string): QValue => vec('char', [...text])
  return list(textOf(whole).split(textOf(separator)).map(piece))
}

export const stringBuiltins: BuiltinTable = {
  lower: { monad: (x) => mapText(x, (s) => s.toLowerCase()) },
  upper: { monad: (x) => mapText(x, (s) => s.toUpperCase()) },
  trim: { monad: (x) => mapText(x, (s) => trimEnd(trimStart(s))) },
  ltrim: { monad: (x) => mapText(x, trimStart) },
  rtrim: { monad: (x) => mapText(x, trimEnd) },
  like: { dyad: like },
  ss: { dyad: substringPositions },
  sv: { dyad: sv },
  vs: { dyad: vs },
}
