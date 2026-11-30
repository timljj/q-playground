// q's reserved words. Built-ins and user variables are looked up first, so the words we do
// implement resolve normally; any other word on this list reports 'nyi (not yet implemented)
// rather than 'name, which would wrongly suggest the user mistyped a variable.
// A name that is on neither this list nor in the built-ins is a genuine undefined name.
const UNSUPPORTED_KEYWORDS: ReadonlySet<string> = new Set([
  'acos', 'aj', 'aj0', 'and', 'asin', 'asof', 'atan', 'attr', 'bin', 'binr', 'cor', 'cos',
  'cov', 'csv', 'do', 'dsave', 'ej', 'ema', 'eval', 'exit', 'fby', 'fkeys',
  'get', 'getenv', 'gtime', 'hclose', 'hcount', 'hdel', 'hopen', 'hsym', 'if',
  'ij', 'insert', 'inv', 'lj', 'ljf', 'load', 'lsq', 'ltime', 'mavg', 'mcount', 'md5',
  'mdev', 'meta', 'mmax', 'mmin', 'mmu', 'msum', 'next', 'or', 'over', 'parse', 'pj', 'prev',
  'prior', 'rand', 'rank', 'read0', 'read1', 'reval', 'rload', 'rsave', 'save', 'scan', 'scov',
  'sdev', 'set', 'setenv', 'show', 'sin', 'ssr', 'svar', 'system', 'tables', 'tan', 'uj',
  'ujf', 'ungroup', 'upsert', 'view', 'views', 'wavg', 'while', 'wj', 'wj1', 'wsum',
  'xasc', 'xcol', 'xcols', 'xdesc', 'xgroup', 'xprev', 'xrank',
])

export const isUnsupportedKeyword = (name: string): boolean => UNSUPPORTED_KEYWORDS.has(name)
