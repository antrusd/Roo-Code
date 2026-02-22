/**
 * Tests for LspImplementationTool - LSP "Go to Implementation" feature.
 *
 * These tests cover:
 * - Input validation (missing parameters)
 * - File not found handling
 * - Position out of bounds
 * - No implementations found
 * - Successful results with Location and LocationLink
 * - Approval flow
 */

import * as vscode from "vscode"

import { lspImplementationTool } from "../LspImplementationTool"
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
		uri: vscode.Uri.file("/test/workspace/types.ts"),
	}
}

// ─── Spies ────────────────────────────────────────────────────────────────────

let openTextDocumentSpy: any
let executeCommandSpy: any

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("LspImplementationTool", () => {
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

			await lspImplementationTool.execute(
				{ filename: "", line: 0, character: 0 } as any,
				mockTask as any,
				callbacks,
			)

			expect(mockTask.consecutiveMistakeCount).toBe(1)
			expect(mockTask.recordToolError).toHaveBeenCalledWith("lsp_implementation")
			expect(mockTask.didToolFailInCurrentTurn).toBe(true)
			expect(mockTask.sayAndCreateMissingParamError).toHaveBeenCalledWith("lsp_implementation", "filename")
			expect(callbacks.pushToolResult).toHaveBeenCalled()
		})

		it("should return error when line is undefined", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()

			await lspImplementationTool.execute(
				{ filename: "/test/file.ts", line: undefined, character: 0 } as any,
				mockTask as any,
				callbacks,
			)

			expect(mockTask.consecutiveMistakeCount).toBe(1)
			expect(mockTask.recordToolError).toHaveBeenCalledWith("lsp_implementation")
			expect(mockTask.sayAndCreateMissingParamError).toHaveBeenCalledWith("lsp_implementation", "line")
		})

		it("should return error when character is undefined", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()

			await lspImplementationTool.execute(
				{ filename: "/test/file.ts", line: 0, character: undefined } as any,
				mockTask as any,
				callbacks,
			)

			expect(mockTask.consecutiveMistakeCount).toBe(1)
			expect(mockTask.recordToolError).toHaveBeenCalledWith("lsp_implementation")
			expect(mockTask.sayAndCreateMissingParamError).toHaveBeenCalledWith("lsp_implementation", "character")
		})
	})

	describe("approval flow", () => {
		it("should return early when approval is denied", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			callbacks.askApproval.mockResolvedValue(false)

			await lspImplementationTool.execute(
				{ filename: "/test/file.ts", line: 0, character: 5 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.askApproval).toHaveBeenCalledWith("tool", expect.any(String))
			expect(callbacks.pushToolResult).not.toHaveBeenCalled()
		})
	})

	describe("file handling", () => {
		it("should return error when file is not found", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()

			openTextDocumentSpy.mockRejectedValueOnce(new Error("File not found"))

			await lspImplementationTool.execute(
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

			await lspImplementationTool.execute(
				{ filename: "/test/file.ts", line: 5, character: 0 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(
				expect.stringContaining("Position out of bounds: line 5"),
			)
		})

		it("should return error when character is out of bounds", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["short", "line 1", "line 2"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			await lspImplementationTool.execute(
				{ filename: "/test/file.ts", line: 0, character: 100 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(
				expect.stringContaining("Position out of bounds: character 100"),
			)
		})
	})

	describe("implementation execution", () => {
		it("should return descriptive message when no implementations found", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["interface Foo {", "  bar(): void", "}"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)
			executeCommandSpy.mockResolvedValueOnce([])

			await lspImplementationTool.execute(
				{ filename: "/test/types.ts", line: 1, character: 2 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(expect.stringContaining("No implementations found"))
		})

		it("should return descriptive message when implementations are null", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["interface Foo {", "  bar(): void", "}"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)
			executeCommandSpy.mockResolvedValueOnce(null)

			await lspImplementationTool.execute(
				{ filename: "/test/types.ts", line: 1, character: 2 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.pushToolResult).toHaveBeenCalledWith(expect.stringContaining("No implementations found"))
		})

		it("should format a single Location result", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["interface Foo {", "  bar(): void", "}"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			const mockLocation = {
				uri: vscode.Uri.file("/test/workspace/impl.ts"),
				range: new vscode.Range(new vscode.Position(10, 2), new vscode.Position(15, 3)),
			}
			executeCommandSpy.mockResolvedValueOnce([mockLocation])

			await lspImplementationTool.execute(
				{ filename: "/test/types.ts", line: 1, character: 2 },
				mockTask as any,
				callbacks,
			)

			const result = callbacks.pushToolResult.mock.calls[0][0]
			expect(result).toContain("Found 1 implementation")
			expect(result).toContain("Range:")
		})

		it("should format multiple Location results", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["interface Foo {", "  bar(): void", "}"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			const mockLocation1 = {
				uri: vscode.Uri.file("/test/workspace/impl1.ts"),
				range: new vscode.Range(new vscode.Position(10, 2), new vscode.Position(15, 3)),
			}
			const mockLocation2 = {
				uri: vscode.Uri.file("/test/workspace/impl2.ts"),
				range: new vscode.Range(new vscode.Position(20, 4), new vscode.Position(25, 5)),
			}
			executeCommandSpy.mockResolvedValueOnce([mockLocation1, mockLocation2])

			await lspImplementationTool.execute(
				{ filename: "/test/types.ts", line: 1, character: 2 },
				mockTask as any,
				callbacks,
			)

			const result = callbacks.pushToolResult.mock.calls[0][0]
			expect(result).toContain("Found 2 implementations")
			expect(result).toContain("1.")
			expect(result).toContain("2.")
		})

		it("should format LocationLink results with targetSelectionRange", async () => {
			const mockTask = createMockTask()
			const callbacks = createMockCallbacks()
			const mockDoc = createMockDocument(3, ["interface Foo {", "  bar(): void", "}"])

			openTextDocumentSpy.mockResolvedValueOnce(mockDoc as any)

			const mockLocationLink = {
				targetUri: vscode.Uri.file("/test/workspace/impl.ts"),
				targetRange: new vscode.Range(new vscode.Position(10, 0), new vscode.Position(20, 1)),
				targetSelectionRange: new vscode.Range(new vscode.Position(10, 6), new vscode.Position(10, 12)),
				originSelectionRange: new vscode.Range(new vscode.Position(1, 2), new vscode.Position(1, 5)),
			}
			executeCommandSpy.mockResolvedValueOnce([mockLocationLink])

			await lspImplementationTool.execute(
				{ filename: "/test/types.ts", line: 1, character: 2 },
				mockTask as any,
				callbacks,
			)

			const result = callbacks.pushToolResult.mock.calls[0][0]
			expect(result).toContain("Found 1 implementation")
			expect(result).toContain("Range:")
			expect(result).toContain("Selection:")
			expect(result).toContain("Origin:")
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

			await lspImplementationTool.execute(
				{ filename: "/test/file.ts", line: 0, character: 0 },
				mockTask as any,
				callbacks,
			)

			expect(callbacks.handleError).toHaveBeenCalledWith("finding LSP implementations", expect.any(Error))
		})
	})
})
