#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { VaSyntaxError } from "./lexer";
import { transpile } from "./parser";
import { VaRuntime, VaRuntimeError, createRuntime } from "./runtime";

const VERSION = "0.2.0";

const SAMPLE_HELLO_VA = `// Welcome to VA — an AI-Native programming language!
// Run this file with: va run hello.va

// Configure the active AI model with an optional fallback
use ai "gemini-2.5-flash" fallback "gemini-2.0-flash"

// Create variables and print output
set name = "World"
show "Hello, " + name + "!"

// Conditionals
set runAi = false
if runAi == true then
  // Set GEMINI_API_KEY in your environment before enabling this
  set answer = ask "Give me one fun fact about programming in a single sentence."
  show "AI says: " + answer
else
  show "Tip: Set runAi = true and export GEMINI_API_KEY to try 'ask'!"
end
`;

export async function runSource(
  source: string,
  filePath?: string,
  runtime: VaRuntime = createRuntime()
): Promise<string> {
  const jsBody = transpile(source, filePath);
  const AsyncFunction = Object.getPrototypeOf(async function () {})
    .constructor as new (
    argName: string,
    body: string
  ) => (__va: VaRuntime) => Promise<void>;

  const fn = new AsyncFunction("__va", `"use strict";\n${jsBody}\n`);
  await fn(runtime);
  return jsBody;
}

function printHelp(): void {
  console.log(`VA Programming Language v${VERSION}

Usage:
  va run <file.va>    Transpile and execute a .va program
  va init             Create a sample hello.va file in the current directory
  va --version        Show version information
  va --help           Show this help message

Environment:
  GEMINI_API_KEY      API key used by the 'ask' keyword to call Gemini models
`);
}

function handleInit(): void {
  const targetPath = path.resolve(process.cwd(), "hello.va");
  if (fs.existsSync(targetPath)) {
    console.error(`Error: '${targetPath}' already exists.`);
    process.exitCode = 1;
    return;
  }

  fs.writeFileSync(targetPath, SAMPLE_HELLO_VA, "utf-8");
  console.log(`Created sample file: ${targetPath}`);
  console.log("Run it with: va run hello.va");
}

async function handleRun(fileArg: string | undefined): Promise<void> {
  if (!fileArg) {
    console.error("Error: Missing file path.\nUsage: va run <file.va>");
    process.exitCode = 1;
    return;
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);

  if (!fs.existsSync(resolvedPath)) {
    console.error(`Error: File not found: ${fileArg}`);
    process.exitCode = 1;
    return;
  }

  const source = fs.readFileSync(resolvedPath, "utf-8");
  await runSource(source, fileArg);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === "--help" || command === "-h" || command === "help") {
    printHelp();
    return;
  }

  if (command === "--version" || command === "-v" || command === "version") {
    console.log(`va v${VERSION}`);
    return;
  }

  try {
    switch (command) {
      case "init":
        handleInit();
        break;
      case "run":
        await handleRun(args[1]);
        break;
      default:
        console.error(`Error: Unknown command '${command}'.`);
        console.error("Run 'va --help' to see available commands.");
        process.exitCode = 1;
    }
  } catch (err) {
    if (err instanceof VaSyntaxError) {
      console.error(err.format());
    } else if (err instanceof VaRuntimeError) {
      console.error(`RuntimeError: ${err.message}`);
    } else if (err instanceof Error) {
      console.error(`Error: ${err.message}`);
    } else {
      console.error(`Error: ${String(err)}`);
    }
    process.exitCode = 1;
  }
}

if (require.main === module) {
  void main();
}
