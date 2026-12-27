import { Token, TokenType, VaSyntaxError, tokenize } from "./lexer";

// --- AST Nodes ---

export type Program = {
  kind: "Program";
  body: Statement[];
};

export type Statement =
  | SetStatement
  | ShowStatement
  | UseAiStatement
  | IfStatement
  | RepeatStatement
  | ForInStatement
  | DefineStatement
  | ReturnStatement
  | ExpressionStatement;

export type SetStatement = {
  kind: "SetStatement";
  name: string;
  value: Expression;
  line: number;
  column: number;
};

export type ShowStatement = {
  kind: "ShowStatement";
  value: Expression;
  line: number;
  column: number;
};

export type UseAiStatement = {
  kind: "UseAiStatement";
  primaryModel: Expression;
  fallbackModel?: Expression;
  line: number;
  column: number;
};

export type IfStatement = {
  kind: "IfStatement";
  condition: Expression;
  thenBranch: Statement[];
  elseBranch?: Statement[];
  line: number;
  column: number;
};

export type RepeatStatement = {
  kind: "RepeatStatement";
  count: Expression;
  body: Statement[];
  line: number;
  column: number;
};

export type ForInStatement = {
  kind: "ForInStatement";
  itemName: string;
  iterable: Expression;
  body: Statement[];
  line: number;
  column: number;
};

export type DefineStatement = {
  kind: "DefineStatement";
  name: string;
  params: string[];
  body: Statement[];
  line: number;
  column: number;
};

export type ReturnStatement = {
  kind: "ReturnStatement";
  value?: Expression;
  line: number;
  column: number;
};

export type ExpressionStatement = {
  kind: "ExpressionStatement";
  expression: Expression;
  line: number;
  column: number;
};

export type Expression =
  | StringLiteral
  | NumberLiteral
  | BooleanLiteral
  | ArrayLiteral
  | Identifier
  | AskExpression
  | IndexExpression
  | MemberExpression
  | CallExpression
  | UnaryExpression
  | BinaryExpression;

export type StringLiteral = {
  kind: "StringLiteral";
  value: string;
};

export type NumberLiteral = {
  kind: "NumberLiteral";
  value: number;
};

export type BooleanLiteral = {
  kind: "BooleanLiteral";
  value: boolean;
};

export type ArrayLiteral = {
  kind: "ArrayLiteral";
  elements: Expression[];
};

export type Identifier = {
  kind: "Identifier";
  name: string;
};

export type AskExpression = {
  kind: "AskExpression";
  prompt: Expression;
  asJson?: boolean;
};

export type IndexExpression = {
  kind: "IndexExpression";
  object: Expression;
  index: Expression;
};

export type MemberExpression = {
  kind: "MemberExpression";
  object: Expression;
  property: string;
};

export type CallExpression = {
  kind: "CallExpression";
  callee: Expression;
  args: Expression[];
};

export type UnaryExpression = {
  kind: "UnaryExpression";
  operator: "-" | "!";
  operand: Expression;
};

export type BinaryExpression = {
  kind: "BinaryExpression";
  operator:
    | "+"
    | "-"
    | "*"
    | "/"
    | "%"
    | "==="
    | "!=="
    | "<"
    | ">"
    | "<="
    | ">="
    | "&&"
    | "||";
  left: Expression;
  right: Expression;
};

// --- Parser ---

export function parse(
  tokens: Token[],
  source?: string,
  filePath?: string
): Program {
  let pos = 0;

  const peek = (offset = 0): Token =>
    tokens[pos + offset] ?? tokens[tokens.length - 1];

  const advance = (): Token => {
    const token = peek();
    if (pos < tokens.length - 1) {
      pos += 1;
    }
    return token;
  };

  const match = (...types: TokenType[]): boolean => {
    if (types.includes(peek().type)) {
      advance();
      return true;
    }
    return false;
  };

  const syntaxError = (message: string, token = peek()): VaSyntaxError =>
    new VaSyntaxError(message, token.line, token.column, source, filePath);

  const expect = (type: TokenType, message: string): Token => {
    const token = peek();
    if (token.type !== type) {
      throw syntaxError(message, token);
    }
    return advance();
  };

  const skipNewlines = (): void => {
    while (peek().type === "NEWLINE") {
      advance();
    }
  };

  const expectEndOfStatement = (): void => {
    const token = peek();
    if (
      token.type === "NEWLINE" ||
      token.type === "EOF" ||
      token.type === "END" ||
      token.type === "ELSE"
    ) {
      skipNewlines();
      return;
    }
    throw syntaxError(
      `Unexpected token '${token.value}'. Expected end of line.`,
      token
    );
  };

  const parseProgram = (): Program => {
    const body: Statement[] = [];
    skipNewlines();
    while (peek().type !== "EOF") {
      body.push(parseStatement());
      skipNewlines();
    }
    return { kind: "Program", body };
  };

  const parseStatement = (): Statement => {
    const token = peek();

    switch (token.type) {
      case "SET":
        return parseSetStatement();
      case "SHOW":
        return parseShowStatement();
      case "USE":
        return parseUseAiStatement();
      case "IF":
        return parseIfStatement();
      case "REPEAT":
        return parseRepeatStatement();
      case "FOR":
        return parseForInStatement();
      case "DEFINE":
        return parseDefineStatement();
      case "RETURN":
        return parseReturnStatement();
      case "IDENTIFIER": {
        const expr = parsePostfix();
        if (expr.kind !== "CallExpression") {
          throw syntaxError(
            `Unexpected identifier '${token.value}'. Expected a statement ('set', 'show', 'use ai', 'if', 'repeat', 'for', 'define', 'return') or a function call.`,
            token
          );
        }
        expectEndOfStatement();
        return {
          kind: "ExpressionStatement",
          expression: expr,
          line: token.line,
          column: token.column,
        };
      }
      case "ELSE":
        throw syntaxError("Unexpected 'else' without matching 'if'.", token);
      case "END":
        throw syntaxError("Unexpected 'end' without matching block.", token);
      default:
        throw syntaxError(
          `Unexpected token '${token.value}'. Expected a statement ('set', 'show', 'use ai', 'if', 'repeat', 'for', 'define', or 'return').`,
          token
        );
    }
  };

  const parseSetStatement = (): SetStatement => {
    const start = expect("SET", "Expected 'set'.");
    const nameToken = expect(
      "IDENTIFIER",
      "Expected a variable name after 'set'."
    );
    expect("EQUALS", `Expected '=' after variable name '${nameToken.value}'.`);
    const value = parseExpression();
    expectEndOfStatement();
    return {
      kind: "SetStatement",
      name: nameToken.value,
      value,
      line: start.line,
      column: start.column,
    };
  };

  const parseShowStatement = (): ShowStatement => {
    const start = expect("SHOW", "Expected 'show'.");
    const value = parseExpression();
    expectEndOfStatement();
    return {
      kind: "ShowStatement",
      value,
      line: start.line,
      column: start.column,
    };
  };

  const parseUseAiStatement = (): UseAiStatement => {
    const start = expect("USE", "Expected 'use'.");
    expect("AI", "Expected 'ai' after 'use'. (Example: use ai \"gemini-2.5-flash\")");
    const primaryModel = parseExpression();

    let fallbackModel: Expression | undefined;
    if (match("FALLBACK")) {
      fallbackModel = parseExpression();
    }

    expectEndOfStatement();
    return {
      kind: "UseAiStatement",
      primaryModel,
      fallbackModel,
      line: start.line,
      column: start.column,
    };
  };

  const parseIfStatement = (): IfStatement => {
    const start = expect("IF", "Expected 'if'.");
    const condition = parseExpression();
    expect("THEN", "Expected 'then' after 'if' condition.");
    skipNewlines();

    const thenBranch: Statement[] = [];
    while (
      peek().type !== "END" &&
      peek().type !== "ELSE" &&
      peek().type !== "EOF"
    ) {
      thenBranch.push(parseStatement());
      skipNewlines();
    }

    let elseBranch: Statement[] | undefined;
    if (match("ELSE")) {
      skipNewlines();
      elseBranch = [];
      while (peek().type !== "END" && peek().type !== "EOF") {
        elseBranch.push(parseStatement());
        skipNewlines();
      }
    }

    if (peek().type !== "END") {
      throw syntaxError(
        `Missing 'end' for 'if' statement started on line ${start.line}.`,
        peek()
      );
    }
    advance(); // consume 'end'
    expectEndOfStatement();

    return {
      kind: "IfStatement",
      condition,
      thenBranch,
      elseBranch,
      line: start.line,
      column: start.column,
    };
  };

  const parseRepeatStatement = (): RepeatStatement => {
    const start = expect("REPEAT", "Expected 'repeat'.");
    const count = parseExpression();
    expect("TIMES", "Expected 'times' after repeat count.");
    skipNewlines();

    const body: Statement[] = [];
    while (peek().type !== "END" && peek().type !== "EOF") {
      body.push(parseStatement());
      skipNewlines();
    }

    if (peek().type !== "END") {
      throw syntaxError(
        `Missing 'end' for 'repeat' loop started on line ${start.line}.`,
        peek()
      );
    }
    advance(); // consume 'end'
    expectEndOfStatement();

    return {
      kind: "RepeatStatement",
      count,
      body,
      line: start.line,
      column: start.column,
    };
  };

  const parseForInStatement = (): ForInStatement => {
    const start = expect("FOR", "Expected 'for'.");
    const itemToken = expect(
      "IDENTIFIER",
      "Expected a loop variable name after 'for'."
    );
    expect("IN", `Expected 'in' after loop variable '${itemToken.value}'.`);
    const iterable = parseExpression();
    skipNewlines();

    const body: Statement[] = [];
    while (peek().type !== "END" && peek().type !== "EOF") {
      body.push(parseStatement());
      skipNewlines();
    }

    if (peek().type !== "END") {
      throw syntaxError(
        `Missing 'end' for 'for' loop started on line ${start.line}.`,
        peek()
      );
    }
    advance(); // consume 'end'
    expectEndOfStatement();

    return {
      kind: "ForInStatement",
      itemName: itemToken.value,
      iterable,
      body,
      line: start.line,
      column: start.column,
    };
  };

  const parseDefineStatement = (): DefineStatement => {
    const start = expect("DEFINE", "Expected 'define'.");
    const nameToken = expect(
      "IDENTIFIER",
      "Expected a function name after 'define'."
    );
    expect("LPAREN", `Expected '(' after function name '${nameToken.value}'.`);

    const params: string[] = [];
    if (peek().type !== "RPAREN") {
      do {
        const param = expect(
          "IDENTIFIER",
          "Expected a parameter name in function definition."
        );
        params.push(param.value);
      } while (match("COMMA"));
    }

    expect("RPAREN", `Expected ')' after parameters for '${nameToken.value}'.`);
    skipNewlines();

    const body: Statement[] = [];
    while (peek().type !== "END" && peek().type !== "EOF") {
      body.push(parseStatement());
      skipNewlines();
    }

    if (peek().type !== "END") {
      throw syntaxError(
        `Missing 'end' for function '${nameToken.value}' started on line ${start.line}.`,
        peek()
      );
    }
    advance(); // consume 'end'
    expectEndOfStatement();

    return {
      kind: "DefineStatement",
      name: nameToken.value,
      params,
      body,
      line: start.line,
      column: start.column,
    };
  };

  const parseReturnStatement = (): ReturnStatement => {
    const start = expect("RETURN", "Expected 'return'.");
    const next = peek();
    if (
      next.type === "NEWLINE" ||
      next.type === "EOF" ||
      next.type === "END" ||
      next.type === "ELSE"
    ) {
      expectEndOfStatement();
      return {
        kind: "ReturnStatement",
        line: start.line,
        column: start.column,
      };
    }

    const value = parseExpression();
    expectEndOfStatement();
    return {
      kind: "ReturnStatement",
      value,
      line: start.line,
      column: start.column,
    };
  };

  // --- Expression Parsing (precedence climbing) ---

  const parseExpression = (): Expression => {
    if (match("ASK")) {
      const prompt = parseOr();
      let asJson = false;
      if (match("AS")) {
        expect("JSON", "Expected 'json' after 'as' in 'ask' expression.");
        asJson = true;
      }
      return { kind: "AskExpression", prompt, asJson };
    }
    return parseOr();
  };

  const parseOr = (): Expression => {
    let left = parseAnd();
    while (match("OR")) {
      const right = parseAnd();
      left = { kind: "BinaryExpression", operator: "||", left, right };
    }
    return left;
  };

  const parseAnd = (): Expression => {
    let left = parseEquality();
    while (match("AND")) {
      const right = parseEquality();
      left = { kind: "BinaryExpression", operator: "&&", left, right };
    }
    return left;
  };

  const parseEquality = (): Expression => {
    let left = parseComparison();
    while (true) {
      if (match("EQEQ")) {
        const right = parseComparison();
        left = { kind: "BinaryExpression", operator: "===", left, right };
      } else if (match("NEQ")) {
        const right = parseComparison();
        left = { kind: "BinaryExpression", operator: "!==", left, right };
      } else {
        break;
      }
    }
    return left;
  };

  const parseComparison = (): Expression => {
    let left = parseAdditive();
    while (true) {
      if (match("LT")) {
        left = { kind: "BinaryExpression", operator: "<", left, right: parseAdditive() };
      } else if (match("GT")) {
        left = { kind: "BinaryExpression", operator: ">", left, right: parseAdditive() };
      } else if (match("LTE")) {
        left = { kind: "BinaryExpression", operator: "<=", left, right: parseAdditive() };
      } else if (match("GTE")) {
        left = { kind: "BinaryExpression", operator: ">=", left, right: parseAdditive() };
      } else {
        break;
      }
    }
    return left;
  };

  const parseAdditive = (): Expression => {
    let left = parseMultiplicative();
    while (true) {
      if (match("PLUS")) {
        left = { kind: "BinaryExpression", operator: "+", left, right: parseMultiplicative() };
      } else if (match("MINUS")) {
        left = { kind: "BinaryExpression", operator: "-", left, right: parseMultiplicative() };
      } else {
        break;
      }
    }
    return left;
  };

  const parseMultiplicative = (): Expression => {
    let left = parseUnary();
    while (true) {
      if (match("STAR")) {
        left = { kind: "BinaryExpression", operator: "*", left, right: parseUnary() };
      } else if (match("SLASH")) {
        left = { kind: "BinaryExpression", operator: "/", left, right: parseUnary() };
      } else if (match("PERCENT")) {
        left = { kind: "BinaryExpression", operator: "%", left, right: parseUnary() };
      } else {
        break;
      }
    }
    return left;
  };

  const parseUnary = (): Expression => {
    if (match("MINUS")) {
      return { kind: "UnaryExpression", operator: "-", operand: parseUnary() };
    }
    if (match("NOT") || match("BANG")) {
      return { kind: "UnaryExpression", operator: "!", operand: parseUnary() };
    }
    return parsePostfix();
  };

  const parsePostfix = (): Expression => {
    let expr = parsePrimary();

    while (true) {
      if (match("LBRACKET")) {
        const index = parseExpression();
        expect("RBRACKET", "Expected ']' after index expression.");
        expr = { kind: "IndexExpression", object: expr, index };
      } else if (match("DOT")) {
        const prop = expect(
          "IDENTIFIER",
          "Expected a property name after '.'."
        );
        expr = { kind: "MemberExpression", object: expr, property: prop.value };
      } else if (match("LPAREN")) {
        const args: Expression[] = [];
        skipNewlines();
        if (peek().type !== "RPAREN") {
          do {
            skipNewlines();
            args.push(parseExpression());
            skipNewlines();
          } while (match("COMMA"));
        }
        expect("RPAREN", "Expected ')' after function arguments.");
        expr = { kind: "CallExpression", callee: expr, args };
      } else {
        break;
      }
    }

    return expr;
  };

  const parsePrimary = (): Expression => {
    const token = peek();

    switch (token.type) {
      case "STRING":
        advance();
        return { kind: "StringLiteral", value: token.value };
      case "NUMBER":
        advance();
        return { kind: "NumberLiteral", value: Number(token.value) };
      case "TRUE":
        advance();
        return { kind: "BooleanLiteral", value: true };
      case "FALSE":
        advance();
        return { kind: "BooleanLiteral", value: false };
      case "IDENTIFIER":
        advance();
        return { kind: "Identifier", name: token.value };
      case "LBRACKET": {
        advance();
        const elements: Expression[] = [];
        skipNewlines();
        if (peek().type !== "RBRACKET") {
          do {
            skipNewlines();
            if (peek().type === "RBRACKET") {
              break;
            }
            elements.push(parseExpression());
            skipNewlines();
          } while (match("COMMA"));
        }
        expect("RBRACKET", "Expected ']' to close list literal.");
        return { kind: "ArrayLiteral", elements };
      }
      case "LPAREN": {
        advance();
        const expr = parseExpression();
        expect("RPAREN", "Expected ')' to close parenthesized expression.");
        return expr;
      }
      case "NEWLINE":
      case "EOF":
        throw syntaxError("Expected an expression.", token);
      default:
        throw syntaxError(
          `Unexpected token '${token.value}' in expression.`,
          token
        );
    }
  };

  return parseProgram();
}

// --- Code Generator (AST -> JavaScript) ---

export function generateJS(program: Program): string {
  const scopes: Set<string>[] = [new Set()];
  const declaredFunctions = new Set<string>();
  let loopCounter = 0;

  // Pre-register top-level functions so they can be called before their definition
  for (const stmt of program.body) {
    if (stmt.kind === "DefineStatement") {
      declaredFunctions.add(stmt.name);
      scopes[0].add(stmt.name);
    }
  }

  const isDeclared = (name: string): boolean => {
    for (let i = scopes.length - 1; i >= 0; i--) {
      if (scopes[i].has(name)) {
        return true;
      }
    }
    return false;
  };

  const declare = (name: string): void => {
    scopes[scopes.length - 1].add(name);
  };

  const emitExpr = (expr: Expression): string => {
    switch (expr.kind) {
      case "StringLiteral":
        return JSON.stringify(expr.value);
      case "NumberLiteral":
        return String(expr.value);
      case "BooleanLiteral":
        return expr.value ? "true" : "false";
      case "ArrayLiteral":
        return `[${expr.elements.map(emitExpr).join(", ")}]`;
      case "Identifier":
        return expr.name;
      case "AskExpression":
        if (expr.asJson) {
          return `(await __va.ask(${emitExpr(expr.prompt)}, { asJson: true }))`;
        }
        return `(await __va.ask(${emitExpr(expr.prompt)}))`;
      case "IndexExpression":
        return `${emitExpr(expr.object)}[${emitExpr(expr.index)}]`;
      case "MemberExpression":
        return `${emitExpr(expr.object)}.${expr.property}`;
      case "CallExpression": {
        const args = expr.args.map(emitExpr).join(", ");
        const calleeCode = emitExpr(expr.callee);
        if (
          expr.callee.kind === "Identifier" &&
          declaredFunctions.has(expr.callee.name)
        ) {
          return `(await ${calleeCode}(${args}))`;
        }
        return `${calleeCode}(${args})`;
      }
      case "UnaryExpression":
        return `(${expr.operator}${emitExpr(expr.operand)})`;
      case "BinaryExpression":
        return `(${emitExpr(expr.left)} ${expr.operator} ${emitExpr(expr.right)})`;
    }
  };

  const emitStmt = (stmt: Statement, indent: string): string => {
    switch (stmt.kind) {
      case "SetStatement": {
        const valueCode = emitExpr(stmt.value);
        if (isDeclared(stmt.name)) {
          return `${indent}${stmt.name} = ${valueCode};`;
        }
        declare(stmt.name);
        return `${indent}let ${stmt.name} = ${valueCode};`;
      }
      case "ShowStatement":
        return `${indent}__va.show(${emitExpr(stmt.value)});`;
      case "UseAiStatement": {
        const primary = emitExpr(stmt.primaryModel);
        if (stmt.fallbackModel) {
          const fallback = emitExpr(stmt.fallbackModel);
          return `${indent}__va.useAi(${primary}, ${fallback});`;
        }
        return `${indent}__va.useAi(${primary});`;
      }
      case "IfStatement": {
        const cond = emitExpr(stmt.condition);
        const lines: string[] = [`${indent}if (${cond}) {`];
        scopes.push(new Set());
        for (const inner of stmt.thenBranch) {
          lines.push(emitStmt(inner, indent + "  "));
        }
        scopes.pop();
        if (stmt.elseBranch && stmt.elseBranch.length > 0) {
          lines.push(`${indent}} else {`);
          scopes.push(new Set());
          for (const inner of stmt.elseBranch) {
            lines.push(emitStmt(inner, indent + "  "));
          }
          scopes.pop();
        }
        lines.push(`${indent}}`);
        return lines.join("\n");
      }
      case "RepeatStatement": {
        const idx = `__va_i_${loopCounter++}`;
        const countCode = emitExpr(stmt.count);
        const lines: string[] = [
          `${indent}for (let ${idx} = 0; ${idx} < (${countCode}); ${idx}++) {`,
        ];
        scopes.push(new Set());
        for (const inner of stmt.body) {
          lines.push(emitStmt(inner, indent + "  "));
        }
        scopes.pop();
        lines.push(`${indent}}`);
        return lines.join("\n");
      }
      case "ForInStatement": {
        const iterCode = emitExpr(stmt.iterable);
        const lines: string[] = [
          `${indent}for (const ${stmt.itemName} of (${iterCode})) {`,
        ];
        const loopScope = new Set<string>([stmt.itemName]);
        scopes.push(loopScope);
        for (const inner of stmt.body) {
          lines.push(emitStmt(inner, indent + "  "));
        }
        scopes.pop();
        lines.push(`${indent}}`);
        return lines.join("\n");
      }
      case "DefineStatement": {
        declare(stmt.name);
        declaredFunctions.add(stmt.name);
        const paramsCode = stmt.params.join(", ");
        const lines: string[] = [
          `${indent}async function ${stmt.name}(${paramsCode}) {`,
        ];
        const fnScope = new Set<string>(stmt.params);
        scopes.push(fnScope);
        for (const inner of stmt.body) {
          lines.push(emitStmt(inner, indent + "  "));
        }
        scopes.pop();
        lines.push(`${indent}}`);
        return lines.join("\n");
      }
      case "ReturnStatement":
        if (stmt.value) {
          return `${indent}return ${emitExpr(stmt.value)};`;
        }
        return `${indent}return;`;
      case "ExpressionStatement":
        return `${indent}${emitExpr(stmt.expression)};`;
    }
  };

  const bodyLines = program.body.map((stmt) => emitStmt(stmt, "  "));
  return bodyLines.join("\n");
}

export function transpile(source: string, filePath?: string): string {
  const tokens = tokenize(source, filePath);
  const ast = parse(tokens, source, filePath);
  return generateJS(ast);
}
