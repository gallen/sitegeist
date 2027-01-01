import type { AgentToolResult } from "@earendil-works/pi-agent-core";
import { type ImageContent, type JsonObject, type Tool, validateToolArguments } from "@earendil-works/pi-ai";
import type { SandboxRuntimeProvider } from "@earendil-works/pi-web-ui";

export interface ReplTool extends Tool {
	execute(id: string, args: object, signal: AbortSignal): Promise<AgentToolResult<unknown>>;
}

const maxStoreChars = 256_000;
const maxImageChars = 4_000_000;

interface ToolCall {
	type: "repl-tool";
	name: string;
	args: JsonObject;
}

interface Output {
	type: "repl-output";
	writes: Record<string, string>;
	images: ImageContent[];
}

export function limitOutput(output: string): string {
	if (output.length <= 40_000) return output;
	return `${output.slice(0, 20_000)}\n[REPL output truncated: ${output.length - 40_000} characters omitted]\n${output.slice(-20_000)}`;
}

// One provider per execution. Only the JSON store is shared across calls in the same panel session.
export class ToolsRuntimeProvider implements SandboxRuntimeProvider {
	readonly images: ImageContent[] = [];
	outputError?: string;
	private controller = new AbortController();
	private signal = this.controller.signal;
	private sandboxId?: string;

	constructor(
		private tools: ReplTool[],
		private store: Map<string, string>,
	) {}

	getDescription() {
		return `Code mode (REPL only, not inside browserjs):
- await tools.NAME(args) for ${this.tools.map((t) => t.name).join(", ")}. api() lists names; api(name) returns the input schema.
- Calls return tool details (extract_document: .extractedText; extract_image: an image block). Use HTTP(S) document URLs. skill only supports get/list.
- Await all calls (30s each). Use Promise.allSettled for independent reads; serialize tab operations.
- Only selected output reaches you: text(value), image(imageBlock or base64 data URL), console logs and return. Limit: 40,000 text characters and 10 images totaling 4M base64 characters.
- store(key, value) and load(key) keep small JSON values across successful calls until the panel reloads (256K characters total). All scripts in the REPL can access these helpers and values; never store secrets or run untrusted code.`;
	}

	getData() {
		return {
			replSchemas: Object.fromEntries(
				this.tools.map((tool) => [
					tool.name,
					tool.name === "skill"
						? {
								type: "object",
								required: ["action"],
								properties: {
									action: { enum: ["get", "list"] },
									name: { type: "string" },
									url: { type: "string" },
									includeLibraryCode: { type: "boolean" },
								},
							}
						: tool.parameters,
				]),
			),
			replStore: [...this.store],
			maxStoreChars,
			maxImageChars,
		};
	}

	getRuntime() {
		// Serialized into the iframe; no references to module scope.
		return () => {
			const runtime = window as unknown as ReturnType<ToolsRuntimeProvider["getData"]> & {
				sendRuntimeMessage(message: ToolCall | Output): Promise<{ result: unknown }>;
				onCompleted(callback: (success: boolean) => Promise<void>): void;
			};
			const names = Object.keys(runtime.replSchemas);
			const values = new Map(runtime.replStore);
			const writes = new Map<string, string>();
			const images: ImageContent[] = [];
			let imageChars = 0;
			Object.assign(window, {
				tools: Object.fromEntries(
					names.map((name) => [
						name,
						async (args: JsonObject = {}) => {
							const response = await runtime.sendRuntimeMessage({ type: "repl-tool", name, args });
							return response.result;
						},
					]),
				),
				api(name?: string) {
					return name === undefined ? names : names.includes(name) ? runtime.replSchemas[name] : undefined;
				},
				text(value: unknown) {
					console.log(value);
				},
				image(value: string | ImageContent) {
					if (typeof value === "string") {
						const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(value);
						if (!match) throw new Error("Expected a base64 image data URL");
						value = { type: "image", mimeType: match[1], data: match[2] };
					}
					if (value?.type !== "image" || !value.data) throw new Error("Expected an image block");
					imageChars += value.data.length;
					if (images.length >= 10 || imageChars > runtime.maxImageChars)
						throw new Error("REPL image limit exceeded");
					images.push(value);
				},
				store(key: string, value: unknown) {
					const json = JSON.stringify(value);
					if (typeof key !== "string" || json === undefined)
						throw new Error("Expected a string key and JSON value");
					if (key.length + json.length > runtime.maxStoreChars) throw new Error("REPL store limit exceeded");
					writes.set(key, json);
				},
				load(key: string) {
					const json = writes.get(key) ?? values.get(key);
					return json === undefined ? undefined : JSON.parse(json);
				},
			});
			runtime.onCompleted(async (success) => {
				if (success && (writes.size || images.length)) {
					await runtime.sendRuntimeMessage({ type: "repl-output", writes: Object.fromEntries(writes), images });
				}
			});
		};
	}

	onExecutionStart(id: string, signal?: AbortSignal) {
		this.sandboxId = id;
		if (signal) this.signal = AbortSignal.any([this.controller.signal, signal]);
	}

	onExecutionEnd() {
		this.controller.abort();
	}

	async handleMessage(
		message: (ToolCall | Output) & { sandboxId: string },
		respond: (response: { success: boolean; result?: unknown; error?: string }) => void,
	) {
		if (message.type !== "repl-tool" && message.type !== "repl-output") return;
		try {
			if (!this.sandboxId || message.sandboxId !== this.sandboxId) throw new Error("No active REPL execution");
			this.signal.throwIfAborted();
			const result = message.type === "repl-tool" ? await this.call(message) : this.save(message);
			this.signal.throwIfAborted();
			respond({ success: true, result });
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			// SandboxIframe logs completion callback failures instead of rejecting execution.
			if (message.type === "repl-output") this.outputError = reason;
			respond({ success: false, error: reason });
		}
	}

	private async call({ name, args }: ToolCall) {
		const tool = this.tools.find((t) => t.name === name);
		if (!tool) throw new Error("Tool not available in REPL");
		if (name === "skill" && args?.action !== "get" && args?.action !== "list")
			throw new Error("REPL skill access is read-only");
		const id = crypto.randomUUID();
		const params: JsonObject = validateToolArguments(tool, { type: "toolCall", id, name, arguments: args });
		if (name === "extract_document") {
			const url = new URL(String(params.url));
			if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
				throw new Error("Expected an HTTP(S) document URL without credentials");
		}
		// The sandbox message bridge stops listening after 30 seconds.
		const signal = AbortSignal.any([this.signal, AbortSignal.timeout(30_000)]);
		const result = await tool.execute(id, params, signal);
		signal.throwIfAborted();
		if (result.isError) throw new Error(result.content.find((c) => c.type === "text")?.text ?? "Tool failed");
		if (name === "extract_image") return result.content.find((c) => c.type === "image");
		return result.details;
	}

	private save({ writes, images }: Output) {
		if (!Array.isArray(images) || images.length + this.images.length > 10)
			throw new Error("REPL image limit exceeded");
		let chars = this.images.reduce((sum, image) => sum + image.data.length, 0);
		const validated = images.map(({ data, mimeType }): ImageContent => {
			if (
				typeof data !== "string" ||
				typeof mimeType !== "string" ||
				!/^image\/(png|jpeg|gif|webp)$/.test(mimeType) ||
				chars + data.length > maxImageChars ||
				!data ||
				!/^[A-Za-z0-9+/]+={0,2}$/.test(data)
			)
				throw new Error("Invalid or oversized REPL image");
			chars += data.length;
			return { type: "image", data, mimeType };
		});
		const entries = Object.entries(writes);
		const next = new Map([...this.store, ...entries]);
		if (JSON.stringify([...next]).length > maxStoreChars) throw new Error("REPL store limit exceeded");
		for (const [, json] of entries) {
			if (typeof json !== "string") throw new Error("Invalid REPL store value");
			JSON.parse(json);
		}
		for (const [key, json] of entries) this.store.set(key, json);
		this.images.push(...validated);
	}
}
