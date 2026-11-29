// q's reserved words. Built-ins and user variables are looked up first, so the words we do
// implement resolve normally; any other word on this list reports 'nyi (not yet implemented)
// rather than 'name, which would wrongly suggest the user mistyped a variable.
// A name that is on neither this list nor in the built-ins is a genuine undefined name.
const UNSUPPORTED_KEYWORDS: ReadonlySet<string> = new Set([
  'abs', 'acos', 'aj', 'aj0', 'all', 'and', 'any', 'asc', 'asin', 'asof', 'atan', 'attr', 'avgs',
  'bin', 'binr', 'by', 'ceiling', 'cols', 'cor', 'cos', 'cov', 'cross', 'csv', 'cut', 'delete',
  'deltas', 'desc', 'dev', 'differ', 'distinct', 'div', 'do', 'dsave', 'ej', 'ema', 'eval',
  'except', 'exec', 'exit', 'exp', 'fby', 'fills', 'fkeys', 'flip', 'from', 'get', 'getenv',
  'group', 'gtime', 'hclose', 'hcount', 'hdel', 'hopen', 'hsym', 'iasc', 'idesc', 'if', 'ij',
  'in', 'insert', 'inter', 'inv', 'key', 'keys', 'like', 'lj', 'ljf', 'load', 'log', 'lower',
  'lsq', 'ltime', 'ltrim', 'mavg', 'maxs', 'mcount', 'md5', 'mdev', 'med', 'meta', 'mins',
  'mmax', 'mmin', 'mmu', 'mod', 'msum', 'neg', 'next', 'not', 'null', 'or', 'over', 'parse',
  'peach', 'pj', 'prd', 'prds', 'prev', 'prior', 'rand', 'rank', 'ratios', 'read0', 'read1',
  'reciprocal', 'reval', 'reverse', 'rload', 'rotate', 'rsave', 'rtrim', 'save', 'scan', 'scov',
  'sdev', 'select', 'set', 'setenv', 'show', 'signum', 'sin', 'sqrt', 'ss', 'ssr', 'string',
  'sublist', 'sums', 'sv', 'svar', 'system', 'tables', 'tan', 'trim', 'type', 'uj', 'ujf',
  'ungroup', 'union', 'update', 'upper', 'upsert', 'value', 'var', 'view', 'views', 'vs',
  'wavg', 'while', 'within', 'wj', 'wj1', 'wsum', 'xasc', 'xbar', 'xcol', 'xcols', 'xdesc',
  'xexp', 'xgroup', 'xkey', 'xlog', 'xprev', 'xrank',
])

export const isUnsupportedKeyword = (name: string): boolean => UNSUPPORTED_KEYWORDS.has(name)
