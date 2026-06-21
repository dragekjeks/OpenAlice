/**
 * Safe mathematical expression evaluation
 *
 * Only allows numbers and basic operators (+ - * / and parentheses). Evaluated
 * with a tiny recursive-descent parser rather than `eval()` — the input regex
 * already rejects anything but digits/operators, but parsing the arithmetic
 * directly removes the eval footgun entirely (no engine, no scope, nothing to
 * escape into).
 */

/**
 * Recursive-descent evaluator for +, -, *, /, parentheses and unary minus.
 * Throws on any malformed token stream; the caller maps that to the public
 * error message.
 */
function evaluateArithmetic(expression: string): number {
  let pos = 0;

  const skipSpaces = () => {
    while (pos < expression.length && /\s/.test(expression[pos]!)) pos++;
  };

  // factor := '-' factor | '(' expr ')' | number
  const parseFactor = (): number => {
    skipSpaces();
    if (expression[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (expression[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (expression[pos] === '(') {
      pos++;
      const value = parseExpr();
      skipSpaces();
      if (expression[pos] !== ')') throw new Error('unbalanced parentheses');
      pos++;
      return value;
    }
    const start = pos;
    while (pos < expression.length && /[\d.]/.test(expression[pos]!)) pos++;
    const token = expression.slice(start, pos);
    if (token === '' || !/^\d*\.?\d+$|^\d+\.$/.test(token)) {
      throw new Error(`expected a number at position ${start}`);
    }
    const value = Number(token);
    if (!isFinite(value)) throw new Error('non-finite number');
    return value;
  };

  // term := factor (('*' | '/') factor)*
  const parseTerm = (): number => {
    let value = parseFactor();
    for (;;) {
      skipSpaces();
      const op = expression[pos];
      if (op !== '*' && op !== '/') break;
      pos++;
      const rhs = parseFactor();
      value = op === '*' ? value * rhs : value / rhs;
    }
    return value;
  };

  // expr := term (('+' | '-') term)*
  const parseExpr = (): number => {
    let value = parseTerm();
    for (;;) {
      skipSpaces();
      const op = expression[pos];
      if (op !== '+' && op !== '-') break;
      pos++;
      const rhs = parseTerm();
      value = op === '+' ? value + rhs : value - rhs;
    }
    return value;
  };

  const result = parseExpr();
  skipSpaces();
  if (pos !== expression.length) throw new Error(`unexpected token at position ${pos}`);
  return result;
}

export function calculate(expression: string): number {
  try {
    // Safety check: only allow numbers, operators, parentheses, and spaces
    if (!/^[\d+\-*/().\s]+$/.test(expression)) {
      throw new Error(
        'Invalid expression: only numbers and basic operators allowed',
      );
    }

    const result = evaluateArithmetic(expression);
    if (typeof result !== 'number' || !isFinite(result)) {
      throw new Error('Invalid calculation result');
    }
    // Precision control: round to 4 decimal places
    return Math.round(result * 10000) / 10000;
  } catch (error) {
    throw new Error(
      `Calculation error: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
