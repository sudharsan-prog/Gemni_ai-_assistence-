// Safe recursive-descent arithmetic expression evaluator (no eval / Function).
// Supports +, -, *, /, %, ^, unary +/-, decimals, and parentheses.

type Token =
  | { type: "number"; value: number }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" };

function tokenize(expr: string): Token[] {
  const cleaned = expr.replace(/,/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  const tokens: Token[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if ("+-*/%^".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dotCount = 0;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        if (cleaned[i] === ".") dotCount++;
        if (dotCount > 1) throw new Error("Invalid number format.");
        numStr += cleaned[i];
        i++;
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) throw new Error("Invalid numeric value.");
      tokens.push({ type: "number", value });
      continue;
    }
    throw new Error(`Unsupported character '${ch}' in expression.`);
  }

  return tokens;
}

export function evaluateExpression(expression: string): { result: number; formatted: string } {
  if (!expression.trim()) {
    throw new Error("Empty expression.");
  }
  if (expression.length > 200) {
    throw new Error("Expression is too long.");
  }

  const tokens = tokenize(expression);
  if (tokens.length === 0) {
    throw new Error("Empty expression.");
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number {
    let left = parseTerm();
    while (peek()?.type === "op" && ((peek() as { value: string }).value === "+" || (peek() as { value: string }).value === "-")) {
      const op = (consume() as { type: "op"; value: string }).value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (
      peek()?.type === "op" &&
      ["*", "/", "%"].includes((peek() as { value: string }).value)
    ) {
      const op = (consume() as { type: "op"; value: string }).value;
      const right = parsePower();
      if (op === "*") left *= right;
      else if (op === "/") {
        if (right === 0) throw new Error("Division by zero.");
        left /= right;
      } else {
        if (right === 0) throw new Error("Modulo by zero.");
        left %= right;
      }
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    if (peek()?.type === "op" && (peek() as { value: string }).value === "^") {
      consume();
      const exponent = parsePower();
      base = Math.pow(base, exponent);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek()?.type === "op") {
      const op = (peek() as { value: string }).value;
      if (op === "+" || op === "-") {
        consume();
        return op === "-" ? -parseUnary() : parseUnary();
      }
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const token = peek();
    if (!token) throw new Error("Unexpected end of expression.");
    if (token.type === "number") {
      consume();
      return token.value;
    }
    if (token.type === "lparen") {
      consume();
      const val = parseExpression();
      const closing = consume();
      if (!closing || closing.type !== "rparen") {
        throw new Error("Missing closing parenthesis.");
      }
      return val;
    }
    throw new Error("Invalid expression syntax.");
  }

  const result = parseExpression();
  if (pos < tokens.length) {
    throw new Error("Unexpected extra tokens in expression.");
  }
  if (!Number.isFinite(result)) {
    throw new Error("Result is not a finite number.");
  }

  const rounded = Math.round(result * 1e10) / 1e10;
  const formatted = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 8,
  }).format(rounded);

  return { result: rounded, formatted };
}
