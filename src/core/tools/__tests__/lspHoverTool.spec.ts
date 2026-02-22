/**
 * Tests for LspHoverTool - LSP hover information retrieval.
 *
 * These tests cover:
 * - Input validation (missing parameters)
 * - File not found handling
 * - Position out of bounds
 * - No hover results
 * - Successful hover with various content types
 * - Approval flow
 */

import * as vscode from "vscode"

import { lspHoverTool } from "../LspHoverTool"
import { formatResponse } from "../../prompts/responses"

// ─── Mocks ────────────────────────────────────────────────────────────────────

vi.mock("../../prompts/responses", () => ({
	formatResponse: {
		toolError: vi.fn((msg: string) => `Error: ${msg}`),
		toolDenied: vi.fn(() => "The user denied this operation."),
	},
}))

// ─── Test Helpers ─────────────────────────────────────────────────────────────

function createMockTask() {
	return {
		cwd: "/test/workspace",
		consecutiveMistakeCount: 0,
		didToolFailInCurrentTurn: false,
		sayAndCreateMissingParamError: vi.fn().mockResolvedValue("Missing required parameter"),
		recordToolError: vi.fn(),
		ask: vi.fn().mockResolvedValue({ response: "yesButtonClicked" }),
		say: vi.fn().mockResolvedValue(undefined),
	}
}

function createMockCallbacks() {
	return {
		pushToolResult: vi.fn(),
		askApproval: vi.fn().mockResolvedValue(true),
		handleError: vi.fn(),
	}
}

function createMockDocument(lineCount: number, lines: string[]) {
	return {
		lineCount,
		lineAt: vi.fn((lineNum: number) => ({
			text: lines[lineNum] || "",
		})),
		uri: vscode.Uri.file("/test/workspace/test.ts"),
	}
}

// ─── Spies ────────────────────────────────────────────────────────────────────

let openTextDocumentSpy: any
let executeCommandSpy: any

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("LspHoverTool", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		openTextDocumentSpy = vi.spyOn(vscode.workspace, "openTextDocument" as any)
		executeCommandSpy = vi.spyOn(vscode.commands, "executeCommand" as any)
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	describe("input validation", () => {
		it("should return error when filename is missing", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()

			await lspHoverTool.execute({ filename: "", line: 0, character: 0 } as any, mockTask as any, callbacks)

			expect(mockTask.consecutiveMistakeCount).toBe(1)
			expect(mockTask.recordToolError).toHaveBeenCalledWith("lsp_hover")
			expect(mockTask.didToolFailInCurrentTurn).toBe(true)
			expect(mockTask.sayAndCreateMissingParamError).toHaveBeenCalledWith("lsp_hover", "filename")
			expect(callbacks.pushToolResult).toHaveBeenCalled()
		})

		it("should return error when line is undefined", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()

			await lspHoverTool.execute(
				{ filename: "/test/file.ts", line: undefined, character: 0 } as any,
				mockTask as any,
				callbacks,
			)

			expect(mockTask.consecutiveMistakeCount).toBe(1)
			expect(mockTask.recordToolError).toHaveBeenCalledWith("lsp_hover")
			expect(mockTask.sayAndCreateMissingParamError).toHaveBeenCalledWith("lsp_hover", "line")
		})

		it("should return error when character is undefined", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()

			await lspHoverTool.execute(
				{ filename: "/test/file.ts", line: 0, character: undefined } as any,
				mockTask as any,
				callbacks,
			)

			expect(mockTask.consecutiveMistakeCount).toBe(1)
			expect(mockTask.recordToolError).toHaveBeenCalledWith("lsp_hover")
			expect(mockTask.sayAndCreateMissingParamError).toHaveBeenCalledWith("lsp_hover", "character")
		})
	})

	describe("approval flow", () => {
		it("should return early when approval is denied", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			callbacks.askApproval.mockResolvedValue(false)

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 0, character: 5 }, mockTask as any, callbacks)

			expect(callbacks.askApproval).toHaveBeenCalledWith("tool", expect.any(String))
			expect(callbacks.pushToolResult).not.toHaveBeenCalled()
		})
	})

	describe("file handling", () => {
		it("should return error when file is not found", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()

			openTextDocumentSpy.mockRejectedValueOnce(new Error("File not found"))

			await lspHoverTool.execute(
				{ filename: "/nonexistent/file.ts", line: 0, character: 0 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(expect.stringContaining("File not found"))
		})
	})

	describe("position validation", () => {
		it("should return error when line is out of bounds", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["line 0", "line 1", "line 2"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 5, character: 0 }, mockTask as any, callbacks)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(
				expect.stringContaining("Position out of bounds: line 5"),
			)
		})

		it("should return error when line is negative", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["line 0", "line 1", "line 2"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			await lspHoverTool.execute(
				{ filename: "/test/file.ts", line: -1, character: 0 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(expect.stringContaining("Position out of bounds"))
		})

		it("should return error when character is out of bounds", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["short", "line 1", "line 2"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			await lspHoverTool.execute(
				{ filename: "/test/file.ts", line: 0, character: 100 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(
				expect.stringContaining("Position out of bounds: character 100"),
			)
		})
	})

	describe("hover execution", () => {
		it("should return descriptive message when no hover results", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["const x = 1", "const y = 2", "const z = 3"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)
			executeCommandSpy.mockResolvedValueOnce([])

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 0, character: 5 }, mockTask as any, callbacks)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(
				expect.stringContaining("No hover information available"),
			)
		})

		it("should return descriptive message when hover results are null", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["const x = 1", "const y = 2", "const z = 3"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)
			executeCommandSpy.mockResolvedValueOnce(null)

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 0, character: 5 }, mockTask as any, callbacks)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(
				expect.stringContaining("No hover information available"),
			)
		})

		it("should format markdown string hover content", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["const x: number = 1", "const y = 2", "const z = 3"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			const mockHover = {
				contents: [new vscode.MarkdownString("```typescript\nconst x: number\n```")],
				range: new vscode.Range(new vscode.Position(0, 6), new vscode.Position(0, 7)),
			}
			executeCommandSpy.mockResolvedValueOnce([mockHover])

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 0, character: 6 }, mockTask as any, callbacks)

			const result = callbacks.pushToolResult.mock.calls[0][0]
			expect(result).toContain("const x: number")
			expect(result).toContain("Range:")
		})

		it("should format plain string hover content", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(1, ["hello world"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			const mockHover = {
				contents: ["This is a plain string hover"],
				range: undefined,
			}
			executeCommandSpy.mockResolvedValueOnce([mockHover])

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 0, character: 0 }, mockTask as any, callbacks)

			const result = callbacks.pushToolResult.mock.calls[0][0]
			expect(result).toContain("This is a plain string hover")
		})

		it("should format { language, value } MarkedString content as fenced code block", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(1, ["function foo() {}"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			const mockHover = {
				contents: [{ language: "typescript", value: "function foo(): void" }],
				range: undefined,
			}
			executeCommandSpy.mockResolvedValueOnce([mockHover])

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 0, character: 9 }, mockTask as any, callbacks)

			const result = callbacks.pushToolResult.mock.calls[0][0]
			expect(result).toContain("```typescript")
			expect(result).toContain("function foo(): void")
			expect(result).toContain("```")
		})

		it("should handle multiple hover results from multiple providers", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(1, ["const x = 1"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			const mockHover1 = {
				contents: [new vscode.MarkdownString("Type info from provider 1")],
				range: new vscode.Range(new vscode.Position(0, 6), new vscode.Position(0, 7)),
			}
			const mockHover2 = {
				contents: [new vscode.MarkdownString("Type info from provider 2")],
				range: new vscode.Range(new vscode.Position(0, 6), new vscode.Position(0, 7)),
			}
			executeCommandSpy.mockResolvedValueOnce([mockHover1, mockHover2])

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 0, character: 6 }, mockTask as any, callbacks)

			const result = callbacks.pushToolResult.mock.calls[0][0]
			expect(result).toContain("Hover Result 1")
			expect(result).toContain("Hover Result 2")
			expect(result).toContain("Type info from provider 1")
			expect(result).toContain("Type info from provider 2")
		})
	})

	describe("error handling", () => {
		it("should call handleError when an unexpected error occurs", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(1, ["const x = 1"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)
			executeCommandSpy.mockImplementationOnce(() => {
				throw new Error("Unexpected error")
			})

			await lspHoverTool.execute({ filename: "/test/file.ts", line: 0, character: 0 }, mockTask as any, callbacks)

			expect(callbacks.handleError).toHaveBeenCalledWith("retrieving LSP hover information", expect.any(Error))
		})
	})
})
