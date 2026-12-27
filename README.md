# VA Programming Language (`va-lang`)

**VA** (`.va`) is an AI-native, beginner-friendly programming language built with TypeScript and Node.js. It transpiles `.va` source files to JavaScript and executes them with built-in Gemini AI runtime helpers.

## Features (v0.1)

- Simple, readable syntax for beginners
- Single-line comments (`//`)
- Variables (`set`) and console output (`show`)
- First-class AI configuration (`use ai "<primary>" fallback "<fallback>"`)
- Built-in Gemini API prompting (`ask`) with automatic fallback on error
- Conditionals (`if <condition> then ... end` with optional `else`)
- Friendly syntax error reporting with line/column pointers

## Prerequisites

- **Node.js** 18 or higher (for native `fetch` support)
- A **Gemini API key** (only required when executing scripts that call `ask`)

## Installation

Clone the repository, install dependencies, build, and link the `va` CLI globally:

```bash
npm install
npm run build
npm link
```

Verify the installation:

```bash
va --version
```

## Quick Start

### 1. Create a starter file

```bash
va init
```

This creates a sample `hello.va` in your current directory.

### 2. Run a `.va` file

```bash
va run examples/hello.va
```

To enable live AI calls via `ask`, set your Gemini API key first:

```bash
export GEMINI_API_KEY="your-gemini-api-key"
```

## Language Syntax

```va
// Comments start with //

// Configure active AI model (with optional fallback model)
use ai "gemini-2.5-flash" fallback "gemini-2.0-flash"

// Declare or reassign variables
set name = "Aarav"
set age = 21

// Print values
show "Hello, " + name + "!"

// Conditionals (supports ==, !=, <, >, <=, >=, and, or, not)
if age >= 18 then
  show "You are an adult."
else
  show "You are a minor."
end

// Call the configured AI model
set answer = ask "Give me a 1-line tip for learning to code."
show answer
```

### New in v0.2

```va
// Lists, indexing, length, and push
set items = ["apple", "banana", "cherry"]
show items[0]
show items.length
items.push("mango")

// Repeat loop
repeat 3 times
  show "Hello"
end

// For-in loop
for fruit in items
  show fruit
end

// Async functions (can call `ask` inside!)
define greet(person)
  return "Hello, " + person + "!"
end

show greet("Vishnu")

// Structured JSON output from Gemini (strips accidental code fences & parses JSON)
set data = ask "Return a JSON object with a 'colors' array." as json
show data.colors[0]
```

Run the v0.2 demo:

```bash
va run examples/v02_demo.va
```

## Project Structure

```text
src/
  lexer.ts    # Tokenizer and formatted VaSyntaxError
  parser.ts   # Recursive-descent parser (AST) and JavaScript transpiler
  runtime.ts  # Built-in show, use ai, and ask runtime (Gemini fetch API)
  cli.ts      # CLI entry point (va run, va init)
examples/
  hello.va    # Sample program demonstrating v0.1 features
  v02_demo.va # Sample program demonstrating v0.2 features
playground/   # Client-side React + Vite + Tailwind web playground (BYOK Gemini)
```

## Web Playground

Run the browser playground locally (100% client-side, reusing `src/lexer.ts` and `src/parser.ts`):

```bash
cd playground && npm install && npm run dev
```

Build for deployment (Cloudflare Pages / Vercel, outputting to `playground/dist`):

```bash
cd playground && npm run build
```

## Development

```bash
npm run build   # Compile TypeScript to dist/
npm test        # Run the built-in Node test suite
```

## License

MIT
