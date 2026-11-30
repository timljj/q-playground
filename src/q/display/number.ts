// q's default float display: 7 significant digits (the \P setting), like C's %g format.
const PRECISION = 7

// Remove trailing zeros after a decimal point ("1.500000" -> "1.5", "2.000" -> "2").
const trimZeros = (text: string): string => (text.includes('.') ? text.replace(/\.?0+$/, '') : text)

// The text of a float or real: "0.1428571", "1e+08", "1.5e-05", "0n", "0w" or "-0w".
export function floatText(n: number): string {
  if (Number.isNaN(n)) return '0n'
  if (!Number.isFinite(n)) return n > 0 ? '0w' : '-0w'
  if (n === 0) return '0'
  // toExponential(6) rounds to 7 significant digits and writes them as "d.dddddde+x", which also tells us the exponent.
  const [mantissa, exponentText] = n.toExponential(PRECISION - 1).split('e')
  const exponent = Number(exponentText)
  if (exponent < -4 || exponent >= PRECISION) {
    // Very large or small: scientific notation with a two-digit exponent, as q (and C) print it.
    const sign = exponent < 0 ? '-' : '+'
    return `${trimZeros(mantissa)}e${sign}${String(Math.abs(exponent)).padStart(2, '0')}`
  }
  // Otherwise plain decimal text with just enough decimals to show 7 significant digits.
  return trimZeros(n.toFixed(Math.max(0, PRECISION - 1 - exponent)))
}

// Text that is a whole number such as "42" or "-7" (such floats get an f suffix in q).
export const looksWhole = (text: string): boolean => /^-?\d+$/.test(text)
