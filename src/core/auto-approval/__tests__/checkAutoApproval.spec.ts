import { checkAutoApproval } from "../index"

describe("checkAutoApproval - LSP tools", () => {
	const baseState = {
		autoApprovalEnabled: true,
		alwaysAllowReadOnly: false,
		alwaysAllowReadOnlyOutsideWorkspace: false,
		alwaysAllowWrite: false,
		alwaysAllowWriteOutsideWorkspace: false,
		alwaysAllowWriteProtected: false,
		alwaysAllowMcp: false,
		alwaysAllowModeSwitch: false,
		alwaysAllowSubtasks: false,
		alwaysAllowExecute: false,
		alwaysAllowLsp: false,
		alwaysAllowFollowupQuestions: false,
		followupAutoApproveTimeoutMs: 0,
	}

	describe("lspHover tool", () => {
		const lspHoverText = JSON.stringify({ tool: "lspHover", path: "/test/file.ts" })

		it("should ask when alwaysAllowLsp is false", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: false },
				ask: "tool",
				text: lspHoverText,
			})
			expect(result.decision).toBe("ask")
		})

		it("should approve when alwaysAllowLsp is true", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true },
				ask: "tool",
				text: lspHoverText,
			})
			expect(result.decision).toBe("approve")
		})

		it("should ask when autoApprovalEnabled is false even if alwaysAllowLsp is true", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, autoApprovalEnabled: false, alwaysAllowLsp: true },
				ask: "tool",
				text: lspHoverText,
			})
			expect(result.decision).toBe("ask")
		})
	})

	describe("lspImplementation tool", () => {
		const lspImplText = JSON.stringify({ tool: "lspImplementation", path: "/test/file.ts" })

		it("should ask when alwaysAllowLsp is false", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: false },
				ask: "tool",
				text: lspImplText,
			})
			expect(result.decision).toBe("ask")
		})

		it("should approve when alwaysAllowLsp is true", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true },
				ask: "tool",
				text: lspImplText,
			})
			expect(result.decision).toBe("approve")
		})
	})

	describe("per-tool LSP flags", () => {
		it("should ask for lspHover when alwaysAllowLspHover is explicitly false", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true, alwaysAllowLspHover: false },
				ask: "tool",
				text: JSON.stringify({ tool: "lspHover" }),
			})
			expect(result.decision).toBe("ask")
		})

		it("should approve lspHover when alwaysAllowLspHover is undefined (defaults to enabled)", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true },
				ask: "tool",
				text: JSON.stringify({ tool: "lspHover" }),
			})
			expect(result.decision).toBe("approve")
		})

		it("should approve lspHover when alwaysAllowLspHover is explicitly true", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true, alwaysAllowLspHover: true },
				ask: "tool",
				text: JSON.stringify({ tool: "lspHover" }),
			})
			expect(result.decision).toBe("approve")
		})

		it("should ask for lspImplementation when alwaysAllowLspImplementation is explicitly false", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true, alwaysAllowLspImplementation: false },
				ask: "tool",
				text: JSON.stringify({ tool: "lspImplementation" }),
			})
			expect(result.decision).toBe("ask")
		})

		it("should approve lspImplementation when alwaysAllowLspImplementation is undefined (defaults to enabled)", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true },
				ask: "tool",
				text: JSON.stringify({ tool: "lspImplementation" }),
			})
			expect(result.decision).toBe("approve")
		})

		it("should still approve lspImplementation when only lspHover is disabled", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true, alwaysAllowLspHover: false },
				ask: "tool",
				text: JSON.stringify({ tool: "lspImplementation" }),
			})
			expect(result.decision).toBe("approve")
		})

		it("should still approve lspHover when only lspImplementation is disabled", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowLsp: true, alwaysAllowLspImplementation: false },
				ask: "tool",
				text: JSON.stringify({ tool: "lspHover" }),
			})
			expect(result.decision).toBe("approve")
		})

		it("should ask for both when both per-tool flags are false", async () => {
			const state = {
				...baseState,
				alwaysAllowLsp: true,
				alwaysAllowLspHover: false,
				alwaysAllowLspImplementation: false,
			}

			const hoverResult = await checkAutoApproval({
				state,
				ask: "tool",
				text: JSON.stringify({ tool: "lspHover" }),
			})
			expect(hoverResult.decision).toBe("ask")

			const implResult = await checkAutoApproval({
				state,
				ask: "tool",
				text: JSON.stringify({ tool: "lspImplementation" }),
			})
			expect(implResult.decision).toBe("ask")
		})
	})

	describe("LSP tools are not affected by readOnly setting", () => {
		it("should not approve lspHover via alwaysAllowReadOnly", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowReadOnly: true, alwaysAllowLsp: false },
				ask: "tool",
				text: JSON.stringify({ tool: "lspHover" }),
			})
			expect(result.decision).toBe("ask")
		})

		it("should not approve lspImplementation via alwaysAllowReadOnly", async () => {
			const result = await checkAutoApproval({
				state: { ...baseState, alwaysAllowReadOnly: true, alwaysAllowLsp: false },
				ask: "tool",
				text: JSON.stringify({ tool: "lspImplementation" }),
			})
			expect(result.decision).toBe("ask")
		})
	})

	describe("state is undefined or missing", () => {
		it("should ask when state is undefined", async () => {
			const result = await checkAutoApproval({
				state: undefined,
				ask: "tool",
				text: JSON.stringify({ tool: "lspHover" }),
			})
			expect(result.decision).toBe("ask")
		})
	})
})
