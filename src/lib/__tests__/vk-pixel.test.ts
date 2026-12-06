import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

const html = readFileSync(
	new URL("../../../index.html", import.meta.url),
	"utf8",
);

function openPage(path: string) {
	const location = new URL(path, "https://example.test");
	const append = vi.fn();
	const window: {
		_tmr?: unknown[];
		trackVkPageView?: (pathname: string, search: string) => void;
	} = {};
	const script = html.match(/<script id="vk-pixel">([\s\S]*?)<\/script>/)?.[1];
	expect(script).toBeDefined();
	runInNewContext(script!, {
		URL,
		URLSearchParams,
		document: {
			referrer: "https://referrer.test/?s=private",
			createElement: () => ({}),
			head: { append },
		},
		location,
		window,
	});
	return { append, window };
}

it.each(["/?s=private", "/calculator?%73=private", "/report", "/missing"])(
	"пропускает загрузку счётчика при прямом открытии %s",
	(path) => {
		const { append, window } = openPage(path);
		expect(append).not.toHaveBeenCalled();
		expect(window._tmr).toBeUndefined();
	},
);

it("считает публичные просмотры без дублей и загружает счётчик один раз", () => {
	const { append, window } = openPage("/?utm_source=vk#example");
	const navigate = window.trackVkPageView!;
	navigate("/", "?utm_source=vk");
	navigate("/calculator", "");
	navigate("/calculator/", "");
	navigate("/calculator", "?s=private");
	navigate("/calculator", "");
	navigate("/about", "");

	expect(append).toHaveBeenCalledExactlyOnceWith(
		expect.objectContaining({
			async: true,
			src: "https://top-fwz1.mail.ru/js/code.js",
		}),
	);
	expect(window._tmr).toMatchObject([
		{
			id: "3826611",
			type: "pageView",
			url: "https://example.test/?utm_source=vk",
			referrer: "https://referrer.test",
		},
		{ url: "https://example.test/calculator" },
		{ url: "https://example.test/calculator" },
		{ url: "https://example.test/about" },
	]);
	expect(JSON.stringify(window._tmr)).not.toContain("private");
});
