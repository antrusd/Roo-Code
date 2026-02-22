import type OpenAI from "openai"

const LSP_IMPLEMENTATION_DESCRIPTION = `Find implementations of a symbol at a specific position using the Language Server Protocol (LSP). This replicates the "Go to Implementation" feature in VS Code — useful for finding concrete implementations of interfaces, abstract classes, or overridden methods.

Parameters:
- filename: (required) The absolute path to the file.
- line: (required) The zero-based line number.
- character: (required) The zero-based column (character offset) within the line.

Example: Finding implementations of an interface method
{ "filename": "/home/user/project/src/types.ts", "line": 5, "character": 8 }`

const FILENAME_PARAMETER_DESCRIPTION = `Absolute path to the target file`

const LINE_PARAMETER_DESCRIPTION = `Zero-based line number`

const CHARACTER_PARAMETER_DESCRIPTION = `Zero-based character offset within the line`

export default {
	type: "function",
	function: {
		name: "lsp_implementation",
		description: LSP_IMPLEMENTATION_DESCRIPTION,
		strict: true,
		parameters: {
			type: "object",
			properties: {
				filename: {
					type: "string",
					description: FILENAME_PARAMETER_DESCRIPTION,
				},
				line: {
					type: "integer",
					description: LINE_PARAMETER_DESCRIPTION,
				},
				character: {
					type: "integer",
					description: CHARACTER_PARAMETER_DESCRIPTION,
				},
			},
			required: ["filename", "line", "character"],
			additionalProperties: false,
		},
	},
} satisfies OpenAI.Chat.ChatCompletionTool
