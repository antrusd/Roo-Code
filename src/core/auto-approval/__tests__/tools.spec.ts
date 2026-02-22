import type { ClineSayTool } from "@roo-code/types"

import { isWriteToolAction, isReadOnlyToolAction, isLspToolAction } from "../tools"

describe("isLspToolAction", () => {
	it("should return true for lspHover", () => {
		const tool: ClineSayTool = { tool: "lspHover" }
		expect(isLspToolAction(tool)).toBe(true)
	})

	it("should return true for lspImplementation", () => {
		const tool: ClineSayTool = { tool: "lspImplementation" }
		expect(isLspToolAction(tool)).toBe(true)
	})

	it("should return false for readFile", () => {
		const tool: ClineSayTool = { tool: "readFile" }
		expect(isLspToolAction(tool)).toBe(false)
	})

	it("should return false for editedExistingFile", () => {
		const tool: ClineSayTool = { tool: "editedExistingFile" }
		expect(isLspToolAction(tool)).toBe(false)
	})

	it("should return false for switchMode", () => {
		const tool: ClineSayTool = { tool: "switchMode" }
		expect(isLspToolAction(tool)).toBe(false)
	})
})

describe("isReadOnlyToolAction", () => {
	it("should return false for lspHover", () => {
		const tool: ClineSayTool = { tool: "lspHover" }
		expect(isReadOnlyToolAction(tool)).toBe(false)
	})

	it("should return false for lspImplementation", () => {
		const tool: ClineSayTool = { tool: "lspImplementation" }
		expect(isReadOnlyToolAction(tool)).toBe(false)
	})
})

describe("isWriteToolAction", () => {
	it("should return false for lspHover", () => {
		const tool: ClineSayTool = { tool: "lspHover" }
		expect(isWriteToolAction(tool)).toBe(false)
	})

	it("should return false for lspImplementation", () => {
		const tool: ClineSayTool = { tool: "lspImplementation" }
		expect(isWriteToolAction(tool)).toBe(false)
	})
})
