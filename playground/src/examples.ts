export interface VaExample {
  id: string;
  label: string;
  code: string;
}

export const VA_EXAMPLES: VaExample[] = [
  {
    id: "hello-v01",
    label: "Hello v0.1",
    code: `// Hello v0.1 — Variables, Conditionals, and Output
set language = "VA"
set version = 0.2
set score = 42

show "Welcome to " + language + " v" + version + "!"

if score >= 40 then
  show "Great score: " + score
else
  show "Keep practicing!"
end

if version == 0.2 and score > 0 then
  show "Everything is working smoothly."
end
`,
  },
  {
    id: "v02-features",
    label: "Lists, Loops & Functions (v0.2)",
    code: `// Lists, Indexing, Loops & Async Functions (v0.2)
set items = ["apple", "banana", "cherry"]
show "First item: " + items[0]
show "Total items: " + items.length

items.push("mango")
show "Updated list:"
for fruit in items
  show "- " + fruit
end

show "Repeat loop:"
repeat 3 times
  show "VA is fun!"
end

define greet(name)
  return "Hello, " + name + "! Welcome to VA v0.2."
end

set msg = greet("Vishnu")
show msg
`,
  },
  {
    id: "ai-byok",
    label: "AI Assistant (BYOK)",
    code: `// AI Assistant (BYOK)
// Open "AI Settings" above and paste your GEMINI_API_KEY to run live calls!
// Your key is stored strictly in localStorage inside your browser.

use ai "gemini-2.5-flash" fallback "gemini-2.0-flash"

set tip = ask "Give me one short, beginner-friendly coding tip in a single sentence."
show "Tip: " + tip

set plan = ask "Return a JSON object with keys 'topic' (string) and 'steps' (array of 3 short strings) for learning AI programming." as json
show "Structured JSON result:"
show plan
`,
  },
];
