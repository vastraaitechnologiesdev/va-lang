import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { tokenize, VaSyntaxError } from "../lexer";
import { transpile } from "../parser";
import { createRuntime, VaRuntimeError } from "../runtime";
import { runSource } from "../cli";

describe("VA lexer", () => {
  it("tokenizes keywords, strings, numbers, operators, and skips comments", () => {
    const src = `// A comment
set greeting = "Hello\\nWorld"
set count = 42.5
show greeting`;
    const tokens = tokenize(src);
    const types = tokens.map((t) => t.type);
    assert.deepEqual(types, [
      "SET",
      "IDENTIFIER",
      "EQUALS",
      "STRING",
      "NEWLINE",
      "SET",
      "IDENTIFIER",
      "EQUALS",
      "NUMBER",
      "NEWLINE",
      "SHOW",
      "IDENTIFIER",
      "EOF",
    ]);
    assert.equal(tokens[3].value, "Hello\nWorld");
    assert.equal(tokens[8].value, "42.5");
  });

  it("throws formatted VaSyntaxError on unterminated string", () => {
    assert.throws(
      () => tokenize('set x = "oops', "broken.va"),
      (err: unknown) => {
        assert.ok(err instanceof VaSyntaxError);
        const formatted = err.format();
        assert.match(formatted, /broken\.va:1:9/);
        assert.match(formatted, /Unterminated string literal/);
        return true;
      }
    );
  });
});

describe("VA parser and transpiler", () => {
  it("transpiles set, reassignment, show, use ai, ask, and if/else blocks", () => {
    const src = `
use ai "gemini-2.5-flash" fallback "gemini-2.0-flash"
set name = "VA"
set name = "VA Language"
set reply = ask "Hi " + name
if name != "" and true then
  show reply
else
  show "empty"
end
`;
    const js = transpile(src);
    assert.match(js, /__va\.useAi\("gemini-2\.5-flash", "gemini-2\.0-flash"\);/);
    assert.match(js, /let name = "VA";/);
    assert.match(js, /\n  name = "VA Language";/);
    assert.match(js, /let reply = \(await __va\.ask\(\("Hi " \+ name\)\)\);/);
    assert.match(js, /if \(\(\(name !== ""\) && true\)\) \{/);
    assert.match(js, /\} else \{/);
  });

  it("reports clean syntax error when 'end' is missing", () => {
    const src = `if true then\n  show "hi"`;
    assert.throws(
      () => transpile(src, "if_err.va"),
      (err: unknown) => {
        assert.ok(err instanceof VaSyntaxError);
        assert.match(err.format(), /Missing 'end'/);
        return true;
      }
    );
  });

  it("reports clean syntax error when '=' is missing in set", () => {
    assert.throws(
      () => transpile("set x 123", "set_err.va"),
      (err: unknown) => {
        assert.ok(err instanceof VaSyntaxError);
        assert.match(err.format(), /Expected '='/);
        return true;
      }
    );
  });
});

describe("VA runtime and execution", () => {
  it("executes a program end-to-end with mocked Gemini primary model", async () => {
    const outputs: unknown[] = [];
    const calls: string[] = [];

    const runtime = createRuntime({
      apiKey: "test-key",
      onShow: (val) => outputs.push(val),
      fetchImpl: async (input) => {
        calls.push(String(input));
        return new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: "Mocked AI reply!" }] } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    await runSource(
      `
use ai "gemini-2.5-flash" fallback "gemini-2.0-flash"
set topic = "VA"
set answer = ask "Tell me about " + topic
if answer != "" then
  show "Got: " + answer
end
`,
      "test.va",
      runtime
    );

    assert.equal(calls.length, 1);
    assert.match(calls[0], /gemini-2\.5-flash:generateContent/);
    assert.deepEqual(outputs, ["Got: Mocked AI reply!"]);
  });

  it("falls back to fallback model when primary fails", async () => {
    const calls: string[] = [];
    const warnings: string[] = [];

    const runtime = createRuntime({
      apiKey: "test-key",
      onWarn: (msg) => warnings.push(msg),
      fetchImpl: async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("primary-model")) {
          return new Response(
            JSON.stringify({ error: { message: "Overloaded" } }),
            { status: 503, statusText: "Service Unavailable" }
          );
        }
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Fallback worked!" }] } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    runtime.useAi("primary-model", "fallback-model");
    const result = await runtime.ask("Hello?");

    assert.equal(result, "Fallback worked!");
    assert.equal(calls.length, 2);
    assert.match(calls[0], /primary-model/);
    assert.match(calls[1], /fallback-model/);
    assert.equal(warnings.length, 1);
  });

  it("throws a clear error when GEMINI_API_KEY is missing", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const runtime = createRuntime();
      await assert.rejects(
        () => runtime.ask("Hello"),
        (err: unknown) => {
          assert.ok(err instanceof VaRuntimeError);
          assert.match(err.message, /GEMINI_API_KEY/);
          return true;
        }
      );
    } finally {
      if (prevKey !== undefined) {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  });
});

describe("VA v0.2 features", () => {
  it("supports lists, indexing, length, push, and for-in loops", async () => {
    const outputs: unknown[] = [];
    const runtime = createRuntime({ onShow: (val) => outputs.push(val) });

    await runSource(
      `
set items = ["apple", "banana", "cherry"]
show items[0]
show items.length
items.push("mango")
for fruit in items
  show fruit
end
`,
      "lists.va",
      runtime
    );

    assert.deepEqual(outputs, [
      "apple",
      3,
      "apple",
      "banana",
      "cherry",
      "mango",
    ]);
  });

  it("supports repeat loops including nested repeats", async () => {
    const outputs: unknown[] = [];
    const runtime = createRuntime({ onShow: (val) => outputs.push(val) });

    await runSource(
      `
set count = 0
repeat 2 times
  repeat 3 times
    set count = count + 1
  end
end
show count
`,
      "repeat.va",
      runtime
    );

    assert.deepEqual(outputs, [6]);
  });

  it("supports async functions with define, return, and ask inside", async () => {
    const outputs: unknown[] = [];
    const runtime = createRuntime({
      apiKey: "test-key",
      onShow: (val) => outputs.push(val),
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: "Namaste Vishnu!" }] } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        ),
    });

    await runSource(
      `
define greet(name)
  return "Hello, " + name
end

define greetWithAi(name)
  set reply = ask "Greet " + name
  return reply
end

set msg = greet("Vishnu")
show msg
show greetWithAi("Vishnu")
`,
      "functions.va",
      runtime
    );

    assert.deepEqual(outputs, ["Hello, Vishnu", "Namaste Vishnu!"]);
  });

  it("supports ask ... as json and strips markdown code fences", async () => {
    const outputs: unknown[] = [];
    let capturedBody: Record<string, unknown> | undefined;

    const runtime = createRuntime({
      apiKey: "test-key",
      onShow: (val) => outputs.push(val),
      fetchImpl: async (_input, init) => {
        capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: '```json\n{"topic": "VA", "steps": ["Install", "Code", "Ship"]}\n```',
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    await runSource(
      `
use ai "gemini-2.5-flash" fallback "gemini-2.0-flash"
set result = ask "Give me a plan" as json
show result.topic
show result.steps.length
show result.steps[2]
`,
      "json.va",
      runtime
    );

    assert.deepEqual(capturedBody?.generationConfig, {
      responseMimeType: "application/json",
    });
    assert.deepEqual(outputs, ["VA", 3, "Ship"]);
  });

  it("retries with fallback model when primary fails or returns invalid JSON", async () => {
    const calls: string[] = [];
    const warnings: string[] = [];

    const runtime = createRuntime({
      apiKey: "test-key",
      onWarn: (msg) => warnings.push(msg),
      fetchImpl: async (input) => {
        const url = String(input);
        calls.push(url);
        if (url.includes("primary-json")) {
          return new Response(
            JSON.stringify({
              candidates: [
                { content: { parts: [{ text: "not valid json {{" }] } },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: '{"ok": true, "count": 2}' }] } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      },
    });

    runtime.useAi("primary-json", "fallback-json");
    const result = await runtime.ask("Return status", { asJson: true });

    assert.deepEqual(result, { ok: true, count: 2 });
    assert.equal(calls.length, 2);
    assert.match(calls[0], /primary-json/);
    assert.match(calls[1], /fallback-json/);
    assert.equal(warnings.length, 1);
  });

  it("reports clean syntax error when 'times' or 'end' is missing in v0.2 constructs", () => {
    assert.throws(
      () => transpile('repeat 3\n  show "hi"\nend', "repeat_err.va"),
      (err: unknown) => {
        assert.ok(err instanceof VaSyntaxError);
        assert.match(err.format(), /Expected 'times'/);
        return true;
      }
    );

    assert.throws(
      () => transpile('define foo(a)\n  return a', "fn_err.va"),
      (err: unknown) => {
        assert.ok(err instanceof VaSyntaxError);
        assert.match(err.format(), /Missing 'end'/);
        return true;
      }
    );
  });
});

