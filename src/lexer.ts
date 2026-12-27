export type TokenType =
  // Literals & Identifiers
  | "IDENTIFIER"
  | "NUMBER"
  | "STRING"
  // Keywords
  | "SET"
  | "SHOW"
  | "USE"
  | "AI"
  | "FALLBACK"
  | "ASK"
  | "IF"
  | "THEN"
  | "ELSE"
  | "END"
  | "TRUE"
  | "FALSE"
  | "AND"
  | "OR"
  | "NOT"
  | "REPEAT"
  | "TIMES"
  | "FOR"
  | "IN"
  | "DEFINE"
  | "RETURN"
  | "AS"
  | "JSON"
  // Operators & Punctuation
  | "EQUALS"      // =
  | "EQEQ"        // ==
  | "NEQ"         // !=
  | "LT"          // <
  | "GT"          // >
  | "LTE"         // <=
  | "GTE"         // >=
  | "PLUS"        // +
  | "MINUS"       // -
  | "STAR"        // *
  | "SLASH"       // /
  | "PERCENT"     // %
  | "BANG"        // !
  | "LPAREN"      // (
  | "RPAREN"      // )
  | "LBRACKET"    // [
  | "RBRACKET"    // ]
  | "COMMA"       // ,
  | "DOT"         // .
  // Structure
  | "NEWLINE"
  | "EOF";

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
}

const KEYWORDS: Record<string, TokenType> = {
  set: "SET",
  show: "SHOW",
  use: "USE",
  ai: "AI",
  fallback: "FALLBACK",
  ask: "ASK",
  if: "IF",
  then: "THEN",
  else: "ELSE",
  end: "END",
  true: "TRUE",
  false: "FALSE",
  and: "AND",
  or: "OR",
  not: "NOT",
  repeat: "REPEAT",
  times: "TIMES",
  for: "FOR",
  in: "IN",
  define: "DEFINE",
  return: "RETURN",
  as: "AS",
  json: "JSON",
};

export class VaSyntaxError extends Error {
  public readonly line: number;
  public readonly column: number;
  public readonly filePath?: string;
  public readonly sourceLine?: string;

  constructor(
    message: string,
    line: number,
    column: number,
    source?: string,
    filePath?: string
  ) {
    super(message);
    this.name = "VaSyntaxError";
    this.line = line;
    this.column = column;
    this.filePath = filePath;

    if (source !== undefined) {
      const lines = source.split(/\r?\n/);
      this.sourceLine = lines[line - 1];
    }
  }

  public format(): string {
    const location = this.filePath
      ? `${this.filePath}:${this.line}:${this.column}`
      : `line ${this.line}, column ${this.column}`;

    const parts: string[] = [`SyntaxError at ${location}: ${this.message}`];

    if (this.sourceLine !== undefined) {
      const lineNum = String(this.line);
      const gutter = " ".repeat(lineNum.length);
      const pointerPad = " ".repeat(Math.max(0, this.column - 1));
      parts.push("");
      parts.push(`  ${gutter} |`);
      parts.push(`  ${lineNum} | ${this.sourceLine}`);
      parts.push(`  ${gutter} | ${pointerPad}^`);
    }

    return parts.join("\n");
  }
}

export function tokenize(source: string, filePath?: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  let line = 1;
  let column = 1;

  const peek = (offset = 0): string => source[pos + offset] ?? "";

  const advance = (): string => {
    const ch = source[pos++] ?? "";
    if (ch === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
    return ch;
  };

  while (pos < source.length) {
    const ch = peek();

    // Horizontal whitespace
    if (ch === " " || ch === "\t" || ch === "\r") {
      advance();
      continue;
    }

    // Newline (significant as statement separator in VA)
    if (ch === "\n") {
      const startLine = line;
      const startCol = column;
      advance();
      // Collapse consecutive newlines
      if (tokens.length > 0 && tokens[tokens.length - 1].type !== "NEWLINE") {
        tokens.push({
          type: "NEWLINE",
          value: "\n",
          line: startLine,
          column: startCol,
        });
      }
      continue;
    }

    // Single-line comment starting with //
    if (ch === "/" && peek(1) === "/") {
      while (pos < source.length && peek() !== "\n") {
        advance();
      }
      continue;
    }

    const startLine = line;
    const startCol = column;

    // String literal ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = advance();
      let value = "";
      let closed = false;

      while (pos < source.length) {
        const next = advance();
        if (next === "\\") {
          if (pos >= source.length) {
            throw new VaSyntaxError(
              "Unterminated escape sequence in string literal",
              line,
              column,
              source,
              filePath
            );
          }
          const escaped = advance();
          switch (escaped) {
            case "n":
              value += "\n";
              break;
            case "r":
              value += "\r";
              break;
            case "t":
              value += "\t";
              break;
            case "\\":
              value += "\\";
              break;
            case '"':
              value += '"';
              break;
            case "'":
              value += "'";
              break;
            default:
              value += escaped;
              break;
          }
          continue;
        }

        if (next === quote) {
          closed = true;
          break;
        }

        if (next === "\n") {
          throw new VaSyntaxError(
            `Unterminated string literal (expected closing ${quote})`,
            startLine,
            startCol,
            source,
            filePath
          );
        }

        value += next;
      }

      if (!closed) {
        throw new VaSyntaxError(
          `Unterminated string literal (expected closing ${quote})`,
          startLine,
          startCol,
          source,
          filePath
        );
      }

      tokens.push({ type: "STRING", value, line: startLine, column: startCol });
      continue;
    }

    // Number literal
    if (isDigit(ch)) {
      let num = "";
      let hasDot = false;

      while (pos < source.length) {
        const c = peek();
        if (isDigit(c)) {
          num += advance();
        } else if (c === "." && !hasDot && isDigit(peek(1))) {
          hasDot = true;
          num += advance();
        } else {
          break;
        }
      }

      tokens.push({ type: "NUMBER", value: num, line: startLine, column: startCol });
      continue;
    }

    // Identifier or keyword
    if (isIdentStart(ch)) {
      let ident = "";
      while (pos < source.length && isIdentPart(peek())) {
        ident += advance();
      }

      const keywordType = KEYWORDS[ident];
      tokens.push({
        type: keywordType ?? "IDENTIFIER",
        value: ident,
        line: startLine,
        column: startCol,
      });
      continue;
    }

    // Two-character operators
    const two = ch + peek(1);
    if (two === "==") {
      advance();
      advance();
      tokens.push({ type: "EQEQ", value: "==", line: startLine, column: startCol });
      continue;
    }
    if (two === "!=") {
      advance();
      advance();
      tokens.push({ type: "NEQ", value: "!=", line: startLine, column: startCol });
      continue;
    }
    if (two === "<=") {
      advance();
      advance();
      tokens.push({ type: "LTE", value: "<=", line: startLine, column: startCol });
      continue;
    }
    if (two === ">=") {
      advance();
      advance();
      tokens.push({ type: "GTE", value: ">=", line: startLine, column: startCol });
      continue;
    }
    if (two === "&&") {
      advance();
      advance();
      tokens.push({ type: "AND", value: "&&", line: startLine, column: startCol });
      continue;
    }
    if (two === "||") {
      advance();
      advance();
      tokens.push({ type: "OR", value: "||", line: startLine, column: startCol });
      continue;
    }

    // Single-character operators and punctuation
    switch (ch) {
      case "=":
        advance();
        tokens.push({ type: "EQUALS", value: "=", line: startLine, column: startCol });
        break;
      case "<":
        advance();
        tokens.push({ type: "LT", value: "<", line: startLine, column: startCol });
        break;
      case ">":
        advance();
        tokens.push({ type: "GT", value: ">", line: startLine, column: startCol });
        break;
      case "+":
        advance();
        tokens.push({ type: "PLUS", value: "+", line: startLine, column: startCol });
        break;
      case "-":
        advance();
        tokens.push({ type: "MINUS", value: "-", line: startLine, column: startCol });
        break;
      case "*":
        advance();
        tokens.push({ type: "STAR", value: "*", line: startLine, column: startCol });
        break;
      case "/":
        advance();
        tokens.push({ type: "SLASH", value: "/", line: startLine, column: startCol });
        break;
      case "%":
        advance();
        tokens.push({ type: "PERCENT", value: "%", line: startLine, column: startCol });
        break;
      case "!":
        advance();
        tokens.push({ type: "BANG", value: "!", line: startLine, column: startCol });
        break;
      case "(":
        advance();
        tokens.push({ type: "LPAREN", value: "(", line: startLine, column: startCol });
        break;
      case ")":
        advance();
        tokens.push({ type: "RPAREN", value: ")", line: startLine, column: startCol });
        break;
      case "[":
        advance();
        tokens.push({ type: "LBRACKET", value: "[", line: startLine, column: startCol });
        break;
      case "]":
        advance();
        tokens.push({ type: "RBRACKET", value: "]", line: startLine, column: startCol });
        break;
      case ",":
        advance();
        tokens.push({ type: "COMMA", value: ",", line: startLine, column: startCol });
        break;
      case ".":
        advance();
        tokens.push({ type: "DOT", value: ".", line: startLine, column: startCol });
        break;
      default:
        throw new VaSyntaxError(
          `Unexpected character '${ch}'`,
          startLine,
          startCol,
          source,
          filePath
        );
    }
  }

  tokens.push({ type: "EOF", value: "", line, column });
  return tokens;
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isIdentStart(ch: string): boolean {
  return (
    (ch >= "a" && ch <= "z") ||
    (ch >= "A" && ch <= "Z") ||
    ch === "_"
  );
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch);
}
