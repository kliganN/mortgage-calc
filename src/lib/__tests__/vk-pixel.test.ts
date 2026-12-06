import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { expect, it, vi } from "vitest";

const template = readFileSync(
	new URL("../../../index.html", import.meta.url),
	"utf8",
);

function openPage(path: string) {
	const head = template.match(/<head>([\s\S]*?)<\/head>/)?.[1];
	expect(head).toContain("<!--vk-pixel-head-->");
	const fragment = readFileSync(
		new URL("../../../scripts/vk-pixel-head.html.txt", import.meta.url),
		"utf8",
	);
	const scripts = [...fragment.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
	const append = vi.fn();
	const insertBefore = vi.fn();
	const window: { _tmr?: unknown[] } = {};
	const context = createContext({
		URLSearchParams,
		document: {
			createElement: (tag: string) => ({ tagName: tag.toUpperCase() }),
			getElementById: (id: string) =>
				append.mock.calls
					.map(([element]) => element)
					.find((element) => element.id === id),
			getElementsByTagName: () => [{ parentNode: { insertBefore } }],
			head: { append },
		},
		location: new URL(path, "https://example.test"),
		window,
	});

	for (const [, script] of scripts) runInContext(script!, context);
	return { insertBefore, window };
}

it.each(["/?s=private", "/calculator?%73=private", "/report", "/missing"])(
	"пропускает загрузку счётчика при прямом открытии %s",
	(path) => {
		const { insertBefore, window } = openPage(path);
		expect(insertBefore).not.toHaveBeenCalled();
		expect(window._tmr).toBeUndefined();
	},
);

it.each(["/?rb_clickid=test&utm_source=vk", "/calculator", "/about"])(
	"запускает оригинальный загрузчик на %s",
	(path) => {
		const { insertBefore, window } = openPage(`${path}#heading`);
		expect(insertBefore).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				id: "tmr-code",
				async: true,
				src: "https://top-fwz1.mail.ru/js/code.js",
			}),
			expect.anything(),
		);
		expect(window._tmr).toMatchObject([
			{ id: "3826611", type: "pageView", url: `https://example.test${path}` },
		]);
	},
);
