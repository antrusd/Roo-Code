import type OpenAI from "openai"

const LSP_HOVER_DESCRIPTION = `Retrieve hover information from the Language Server Protocol (LSP) for a specific position in a file. This replicates the exact mechanism VS Code uses when you hover over code — returning type signatures, documentation, parameter info, and other details from all active language servers.

Parameters:
- filename: (required) The absolute path to the file.
- line: (required) The zero-based line number.
- character: (required) The zero-based column (character offset) within the line.

Example: Getting hover info for a symbol
{ "filename": "/home/user/project/src/app.ts", "line": 10, "character": 15 }`

const FILENAME_PARAMETER_DESCRIPTION = `Absolute path to the target file`

const LINE_PARAMETER_DESCRIPTION = `Zero-based line number`

const CHARACTER_PARAMETER_DESCRIPTION = `Zero-based character offset within the line`

export default {
	type: "function",
	function: {
		name: "lsp_hover",
		description: LSP_HOVER_DESCRIPTION,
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
