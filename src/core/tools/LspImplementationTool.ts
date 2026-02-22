import * as vscode from "vscode"

import type { ClineSayTool } from "@roo-code/types"

import { Task } from "../task/Task"
import { formatResponse } from "../prompts/responses"
import type { ToolUse } from "../../shared/tools"

import { BaseTool, ToolCallbacks } from "./BaseTool"

interface LspImplementationParams {
	filename: string
	line: number
	character: number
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

/**
 * Type guard for vscode.LocationLink (has targetUri instead of uri).
 */
function isLocationLink(loc: vscode.Location | vscode.LocationLink): loc is vscode.LocationLink {
	return "targetUri" in loc
}

export class LspImplementationTool extends BaseTool<"lsp_implementation"> {
	readonly name = "lsp_implementation" as const

	async execute(params: LspImplementationParams, task: Task, callbacks: ToolCallbacks): Promise<void> {
		const { askApproval, handleError, pushToolResult } = callbacks
		const { filename, line, character } = params

		try {
			// Validate required parameters
			if (!filename) {
				task.consecutiveMistakeCount++
				task.recordToolError("lsp_implementation")
				task.didToolFailInCurrentTurn = true
				pushToolResult(await task.sayAndCreateMissingParamError("lsp_implementation", "filename"))
				return
			}

			if (line === undefined || line === null) {
				task.consecutiveMistakeCount++
				task.recordToolError("lsp_implementation")
				task.didToolFailInCurrentTurn = true
				pushToolResult(await task.sayAndCreateMissingParamError("lsp_implementation", "line"))
				return
			}

			if (character === undefined || character === null) {
				task.consecutiveMistakeCount++
				task.recordToolError("lsp_implementation")
				task.didToolFailInCurrentTurn = true
				pushToolResult(await task.sayAndCreateMissingParamError("lsp_implementation", "character"))
				return
			}

			task.consecutiveMistakeCount = 0

			const sharedMessageProps: ClineSayTool = {
				tool: "lspImplementation",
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

			// Execute implementation provider
			const position = new vscode.Position(line, character)
			const locations = await vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>(
				"vscode.executeImplementationProvider",
				document.uri,
				position,
			)

			// Handle no results
			if (!locations || locations.length === 0) {
				pushToolResult(
					`No implementations found at ${filename}:${line}:${character}. This could mean no LSP server is active for this file type, the symbol has no implementations, or the symbol is already a concrete implementation.`,
				)
				return
			}

			// Format results
			const results: string[] = []
			results.push(`Found ${locations.length} implementation${locations.length > 1 ? "s" : ""}:`)
			results.push("")

			for (let i = 0; i < locations.length; i++) {
				const loc = locations[i]
				const parts: string[] = []

				if (isLocationLink(loc)) {
					const targetPath = vscode.workspace.asRelativePath(loc.targetUri, false)
					const range = formatRange(loc.targetRange)
					parts.push(`${i + 1}. ${targetPath}`)
					parts.push(
						`   Range: [${range.start.line}:${range.start.character}] to [${range.end.line}:${range.end.character}]`,
					)

					if (loc.targetSelectionRange) {
						const selRange = formatRange(loc.targetSelectionRange)
						parts.push(
							`   Selection: [${selRange.start.line}:${selRange.start.character}] to [${selRange.end.line}:${selRange.end.character}]`,
						)
					}

					if (loc.originSelectionRange) {
						const origRange = formatRange(loc.originSelectionRange)
						parts.push(
							`   Origin: [${origRange.start.line}:${origRange.start.character}] to [${origRange.end.line}:${origRange.end.character}]`,
						)
					}
				} else {
					const targetPath = vscode.workspace.asRelativePath(loc.uri, false)
					const range = formatRange(loc.range)
					parts.push(`${i + 1}. ${targetPath}`)
					parts.push(
						`   Range: [${range.start.line}:${range.start.character}] to [${range.end.line}:${range.end.character}]`,
					)
				}

				results.push(parts.join("\n"))
			}

			pushToolResult(results.join("\n"))
		} catch (error) {
			await handleError("finding LSP implementations", error)
		}
	}

	override async handlePartial(task: Task, block: ToolUse<"lsp_implementation">): Promise<void> {
		const filename: string | undefined = block.params.filename
		const line: string | undefined = block.params.line
		const character: string | undefined = block.params.character

		const sharedMessageProps: ClineSayTool = {
			tool: "lspImplementation",
			path: filename ?? "",
			content: line !== undefined && character !== undefined ? `line ${line}, character ${character}` : "",
		}

		const partialMessage = JSON.stringify(sharedMessageProps)
		await task.ask("tool", partialMessage, block.partial).catch(() => {})
	}
}

export const lspImplementationTool = new LspImplementationTool()
