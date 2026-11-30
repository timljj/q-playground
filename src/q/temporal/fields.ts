// The parts of a date or time that dot notation can pull out, as in `t.minute` or `d.year`.
// They are the names the lexer recognises after a dot; builtins/field.ts gives them their meaning.
export const FIELD_NAMES = [
  'year', 'month', 'date', 'dd', 'mm', 'time', 'hh', 'uu', 'minute', 'ss', 'second',
] as const

export type FieldName = (typeof FIELD_NAMES)[number]
