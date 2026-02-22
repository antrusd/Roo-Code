import * as vscode from "vscode"

import type { ClineSayTool } from "@roo-code/types"

import { Task } from "../task/Task"
import { formatResponse } from "../prompts/responses"
import type { ToolUse } from "../../shared/tools"

import { BaseTool, ToolCallbacks } from "./BaseTool"

interface LspHoverParams {
	filename: string
	line: number
	character: number
}

/**
 * Formats a single hover content item to a string.
 *
 * vscode.Hover.contents is an array of MarkedString | MarkdownString.
 * - MarkdownString: use .value
 * - string: use directly
 * - { language, value }: format as fenced code block
 */
function formatHoverContent(content: vscode.MarkedString | vscode.MarkdownString): string {
	if (typeof content === "string") {
		return content
	}
	if (content instanceof vscode.MarkdownString) {
		return content.value
	}
	// { language, value } — deprecated MarkedString format
	if ("language" in content && "value" in content) {
		return `\`\`\`${content.language}\n${content.value}\n\`\`\``
	}
	return String(content)
}

/**
 * Formats a vscode.Range to a serializable object.
 */
function formatRange(range: vscode.Range): {
	start: { line: number; character: number }
	end: { line: number; character: number }
} {
	return {
		start: { line: range.start.line, character: range.start.character },
		end: { line: range.end.line, character: range.end.character },
	}
}

export class LspHoverTool extends BaseTool<"lsp_hover"> {
	readonly name = "lsp_hover" as const

	async execute(params: LspHoverParams, task: Task, callbacks: ToolCallbacks): Promise<void> {
		const { askApproval, handleError, pushToolResult } = callbacks
		const { filename, line, character } = params

		try {
			// Validate required parameters
			if (!filename) {
				task.consecutiveMistakeCount++
				task.recordToolError("lsp_hover")
				task.didToolFailInCurrentTurn = true
				pushToolResult(await task.sayAndCreateMissingParamError("lsp_hover", "filename"))
				return
			}

			if (line === undefined || line === null) {
				task.consecutiveMistakeCount++
				task.recordToolError("lsp_hover")
				task.didToolFailInCurrentTurn = true
				pushToolResult(await task.sayAndCreateMissingParamError("lsp_hover", "line"))
				return
			}

			if (character === undefined || character === null) {
				task.consecutiveMistakeCount++
				task.recordToolError("lsp_hover")
				task.didToolFailInCurrentTurn = true
				pushToolResult(await task.sayAndCreateMissingParamError("lsp_hover", "character"))
				return
			}

			task.consecutiveMistakeCount = 0

			const sharedMessageProps: ClineSayTool = {
				tool: "lspHover",
				path: filename,
				content: `line ${line}, character ${character}`,
			}

			const completeMessage = JSON.stringify(sharedMessageProps)
			const didApprove = await askApproval("tool", completeMessage)

			if (!didApprove) {
				return
			}

			// Open the document
			let document: vscode.TextDocument
			try {
				document = await vscode.workspace.openTextDocument(vscode.Uri.file(filename))
			} catch {
				pushToolResult(
					formatResponse.toolError(
						`File not found: ${filename}. Ensure the path is absolute and the file exists.`,
					),
				)
				return
			}

			// Validate position bounds
			if (line < 0 || line >= document.lineCount) {
				pushToolResult(
					formatResponse.toolError(
						`Position out of bounds: line ${line} exceeds document length of ${document.lineCount} lines (0-indexed).`,
					),
				)
				return
			}

			const lineText = document.lineAt(line).text
			if (character < 0 || character > lineText.length) {
				pushToolResult(
					formatResponse.toolError(
						`Position out of bounds: character ${character} exceeds line ${line} length of ${lineText.length} characters (0-indexed).`,
					),
				)
				return
			}

			// Execute hover provider
			const position = new vscode.Position(line, character)
			const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
				"vscode.executeHoverProvider",
				document.uri,
				position,
			)

			// Handle no results
			if (!hovers || hovers.length === 0) {
				pushToolResult(
					`No hover information available at ${filename}:${line}:${character}. This could mean no LSP server is active for this file type, or there is no symbol at the given position.`,
				)
				return
			}

			// Format results
			const results: string[] = []

			for (let i = 0; i < hovers.length; i++) {
				const hover = hovers[i]
				const parts: string[] = []

				if (hovers.length > 1) {
					parts.push(`## Hover Result ${i + 1}`)
				}

				// Format contents
				const contentStrings = hover.contents.map(formatHoverContent).filter((s) => s.trim().length > 0)
				if (contentStrings.length > 0) {
					parts.push(contentStrings.join("\n\n"))
				}

				// Include range if available
				if (hover.range) {
					const range = formatRange(hover.range)
					parts.push(
						`\nRange: [${range.start.line}:${range.start.character}] to [${range.end.line}:${range.end.character}]`,
					)
				}

				results.push(parts.join("\n"))
			}

			pushToolResult(results.join("\n\n---\n\n"))
		} catch (error) {
			await handleError("retrieving LSP hover information", error)
		}
	}

	override async handlePartial(task: Task, block: ToolUse<"lsp_hover">): Promise<void> {
		const filename: string | undefined = block.params.filename
		const line: string | undefined = block.params.line
		const character: string | undefined = block.params.character

		const sharedMessageProps: ClineSayTool = {
			tool: "lspHover",
			path: filename ?? "",
			content: line !== undefined && character !== undefined ? `line ${line}, character ${character}` : "",
		}

		const partialMessage = JSON.stringify(sharedMessageProps)
		await task.ask("tool", partialMessage, block.partial).catch(() => {})
	}
}

export const lspHoverTool = new LspHoverTool()
