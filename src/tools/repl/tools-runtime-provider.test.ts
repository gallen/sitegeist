import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { limitOutput, type ReplTool, ToolsRuntimeProvider } from "./tools-runtime-provider.js";

const documentTool: ReplTool = {
	name: "extract_document",
	description: "Test document",
	parameters: { type: "object", required: ["url"], properties: { url: { type: "string" } } },
	async execute(_id, args) {
		return { content: [{ type: "text", text: "intermediate" }], details: args };
	},
};

function sandbox(provider: ToolsRuntimeProvider, signal?: AbortSignal) {
	provider.onExecutionStart("test", signal);
	const logs: unknown[] = [];
	const window = {
		...provider.getData(),
		onCompleted(callback: (success: boolean) => Promise<void>) {
			this.complete = callback;
		},
		complete: async (_success: boolean) => {},
		sendRuntimeMessage(message: Parameters<ToolsRuntimeProvider["handleMessage"]>[0]) {
			return new Promise((resolve, reject) => {
				void provider.handleMessage(structuredClone({ ...message, sandboxId: "test" }), (response) => {
					if (response.success) resolve(response);
					else reject(new Error(response.error));
				});
			});
		},
	};
	// Like SandboxIframe, inject the serialized function without module scope.
	runInNewContext(`(${provider.getRuntime()})()`, { window, console: { log: (value: unknown) => logs.push(value) } });
	return {
		logs,
		run: (code: string) => runInNewContext(`(async () => {${code}})()`, window),
		complete: (success = true) => window.complete(success),
	};
}

test("REPL discovers schemas, filters tool results and retains only successful session writes", async () => {
	const store = new Map<string, string>();
	const first = new ToolsRuntimeProvider([documentTool], store);
	const runtime = sandbox(first);
	await runtime.run(`
		const name = api()[0];
		text(api(name).required[0]);
		const docs = await Promise.all(['a','b'].map(id => tools[name]({url: 'https://example.org/' + id})));
		store('last', docs[1].url);
		text(load('last'));
		image('data:image/png;base64,YQ==');
	`);
	await runtime.complete();
	assert.deepEqual(runtime.logs, ["url", "https://example.org/b"]);
	assert.deepEqual(first.images, [{ type: "image", mimeType: "image/png", data: "YQ==" }]);
	const next = sandbox(new ToolsRuntimeProvider([], store));
	assert.equal(await next.run(`return load('last')`), "https://example.org/b");
	await next.run(`store('last', false)`);
	await next.complete(false);
	assert.equal(store.get("last"), '"https://example.org/b"');
});

test("host rejects forged calls, invalid arguments, skill writes and non-HTTP document URLs", async () => {
	const skill = { ...documentTool, name: "skill", parameters: { type: "object" } };
	const provider = new ToolsRuntimeProvider([skill, documentTool], new Map());
	const { run } = sandbox(provider);
	await assert.rejects(run(`await sendRuntimeMessage({type:'repl-tool',name:'debugger',args:{}})`), /not available/);
	await assert.rejects(run(`await tools.skill({action:'delete'})`), /read-only/);
	assert.equal(await run(`return (await tools.skill({action:'list'})).action`), "list");
	await assert.rejects(run(`await tools.extract_document({})`), /Validation failed/);
	await assert.rejects(run(`await tools.extract_document({url:'file:///private'})`), /HTTP/);
	provider.onExecutionEnd();
	await assert.rejects(run(`await tools.skill({action:'get'})`), /abort/i);
});

test("only explicitly emitted images reach the REPL result", async () => {
	const block = { type: "image" as const, mimeType: "image/png", data: "YQ==" };
	const tool: ReplTool = {
		...documentTool,
		name: "extract_image",
		parameters: { type: "object" },
		async execute() {
			return { content: [block], details: { mode: "screenshot" } };
		},
	};
	const provider = new ToolsRuntimeProvider([tool], new Map());
	const runtime = sandbox(provider);
	await runtime.run(`await tools.extract_image(); image(await tools.extract_image())`);
	await runtime.complete();
	assert.deepEqual(provider.images, [block]);
});

test("parent cancellation reaches in-flight tools", async () => {
	const controller = new AbortController();
	const tool: ReplTool = {
		...documentTool,
		async execute(_id, _args, signal) {
			controller.abort();
			assert.equal(signal.aborted, true);
			return { content: [], details: {} };
		},
	};
	const { run } = sandbox(new ToolsRuntimeProvider([tool], new Map()), controller.signal);
	await assert.rejects(run(`await tools.extract_document({url:'https://example.org/'})`), /abort/i);
});

test("REPL bounds text and rejects oversized session writes atomically", async () => {
	const store = new Map<string, string>();
	const runtime = sandbox(new ToolsRuntimeProvider([], store));
	await runtime.run(`store('one', 'a'.repeat(150000)); store('two', 'b'.repeat(150000))`);
	await assert.rejects(runtime.complete(), /store limit/);
	assert.equal(store.size, 0);
	assert.match(limitOutput(`start${"a".repeat(50000)}end`), /^starta+\n\[REPL output truncated: .*\]\na+end$/);
});
