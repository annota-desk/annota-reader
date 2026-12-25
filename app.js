function el(tag, options = {}, children) {
	const node = document.createElement(tag);
	if (options.className) node.className = options.className;
	if (options.text !== void 0) node.textContent = options.text;
	if (options.title !== void 0) node.title = options.title;
	if (options.dataset) for (const [key, value] of Object.entries(options.dataset)) node.dataset[key] = value;
	if (options.attrs) for (const [key, value] of Object.entries(options.attrs)) node.setAttribute(key, value);
	if (options.disabled && "disabled" in node) node.disabled = true;
	if (options.onClick) node.addEventListener("click", options.onClick);
	if (options.onContextMenu) node.addEventListener("contextmenu", options.onContextMenu);
	if (options.onKeyDown) node.addEventListener("keydown", options.onKeyDown);
	append(node, children);
	return node;
}
function append(parent, children) {
	if (children == null) return;
	const list = Array.isArray(children) ? children : [children];
	for (const child of list) {
		if (child == null) continue;
		parent.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
	}
}
function clear(node) {
	while (node.firstChild) node.removeChild(node.firstChild);
}
function render(container, children) {
	clear(container);
	append(container, children);
}
function requireElement(id) {
	const node = document.getElementById(id);
	if (!node) throw new Error(`annota.html is missing an element with id "${id}"`);
	return node;
}
function message(text, kind = "empty") {
	return el("p", {
		className: kind === "error" ? "notice notice-error" : "notice",
		text
	});
}
const ruled$1 = /* @__PURE__ */ new Set();
const FILL_ALPHA = .28;
const HOVER_ALPHA = .42;
function colorKey(color) {
	const match = /^#([0-9a-fA-F]{6})$/.exec(color.trim());
	return match ? match[1].toLowerCase() : null;
}
function rgbaFrom(key, alpha) {
	const n = parseInt(key, 16);
	return `rgba(${n >> 16 & 255}, ${n >> 8 & 255}, ${n & 255}, ${alpha})`;
}
function ensureHighlightColorRules(colors) {
	const sheet = document.styleSheets[0];
	if (!sheet) return;
	for (const color of colors) {
		if (!color) continue;
		const key = colorKey(color);
		if (!key || ruled$1.has(key)) continue;
		try {
			sheet.insertRule(`.highlight-mark[data-highlight-color="${key}"] { --highlight-bg: ${rgbaFrom(key, FILL_ALPHA)}; --highlight-bg-hover: ${rgbaFrom(key, HOVER_ALPHA)}; }`, sheet.cssRules.length);
			ruled$1.add(key);
		} catch {}
	}
}
function lettersBefore(within, node, offset) {
	const range = document.createRange();
	range.setStart(within, 0);
	range.setEnd(node, offset);
	return range.toString().length;
}
function placeInText(paragraphs, node, offset) {
	let start = 0;
	let last = 0;
	const point = document.createRange();
	point.setStart(node, offset);
	for (const p of paragraphs) {
		if (p.contains(node)) return start + lettersBefore(p, node, offset);
		const whole = document.createRange();
		whole.selectNodeContents(p);
		if (whole.compareBoundaryPoints(Range.END_TO_START, point) > 0) return last;
		const length = p.textContent?.length ?? 0;
		last = start + length;
		start += length + 2;
	}
	return last;
}
function paragraphOffsets(container) {
	const paragraphs = Array.from(container.querySelectorAll(".reading-text p"));
	const out = [];
	let cursor = 0;
	for (const [index, node] of paragraphs.entries()) {
		if (index > 0) cursor += 2;
		const length = node.textContent?.length ?? 0;
		out.push({
			node,
			start: cursor,
			length
		});
		cursor += length;
	}
	return out;
}
function paintHighlights(container, highlights, selectedHighlightId = null) {
	const painted = highlights.filter((h) => h.resolved && h.displayStart != null && h.displayEnd != null);
	if (painted.length === 0) return;
	ensureHighlightColorRules(painted.map((h) => h.color));
	const colorOf = new Map(painted.map((h) => [h.id, h.color ? colorKey(h.color) : null]));
	for (const paragraph of paragraphOffsets(container)) {
		const text = paragraph.node.textContent ?? "";
		paragraph.start + paragraph.length;
		const spans = painted.map((h) => ({
			id: h.id,
			from: Math.max(0, h.displayStart - paragraph.start),
			to: Math.min(paragraph.length, h.displayEnd - paragraph.start)
		})).filter((s) => s.to > s.from && s.from < paragraph.length && s.to > 0).sort((a, b) => a.from - b.from);
		if (spans.length === 0) continue;
		const pieces = [];
		let cursor = 0;
		for (const span of spans) {
			if (span.from < cursor) continue;
			if (span.from > cursor) pieces.push(text.slice(cursor, span.from));
			pieces.push(el("mark", {
				className: span.id === selectedHighlightId ? "highlight-mark highlight-mark-selected" : "highlight-mark",
				text: text.slice(span.from, span.to),
				dataset: {
					highlightId: String(span.id),
					...colorOf.get(span.id) ? { highlightColor: colorOf.get(span.id) } : {}
				},
				title: "Click to select this highlight"
			}));
			cursor = span.to;
		}
		if (cursor < text.length) pieces.push(text.slice(cursor));
		const heads = pageHeadsIn(paragraph.node);
		paragraph.node.replaceChildren(...pieces.map((p) => typeof p === "string" ? document.createTextNode(p) : p));
		for (const head of heads) insertAtTextOffset(paragraph.node, head.offset, head.node);
	}
}
function pageHeadsIn(paragraph) {
	const found = [];
	let offset = 0;
	const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
	for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeType === Node.TEXT_NODE) offset += n.data.length;
	else if (n.classList.contains("reading-page-head")) found.push({
		offset,
		node: n
	});
	return found;
}
function insertAtTextOffset(paragraph, offset, node) {
	const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
	let at = 0;
	for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		if (offset <= at + n.data.length) {
			const after = offset - at < n.data.length ? n.splitText(offset - at) : null;
			n.parentNode.insertBefore(node, after ?? n.nextSibling);
			return;
		}
		at += n.data.length;
	}
	paragraph.append(node);
}
function formatDay(iso) {
	if (!iso) return "";
	return new Date(iso).toLocaleDateString("en-GB", {
		day: "numeric",
		month: "short",
		year: "numeric"
	});
}
function ownTextMeta(confirmedAt) {
	return confirmedAt ? `The page’s own text, confirmed ${formatDay(confirmedAt)}` : "The page’s own text";
}
function volumeLine(title, volumeLabel) {
	const text = (volumeLabel ?? "").trim();
	if (text === "") return null;
	const same = (a) => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
	return same(text) === same(title) ? null : text;
}
function renderReadingText(container, work, result, notice) {
	const paragraphElements = paragraphsWithHeads(result.text, result.pageHeads ?? []);
	const volume = volumeLine(work.work.title, work.volumeLabel);
	render(container, [
		el("h3", {
			className: "reading-title",
			text: work.work.title
		}),
		volume ? el("p", {
			className: "reading-byline",
			text: volume
		}) : null,
		el("p", {
			className: "reading-meta",
			text: `${work.ownText ? ownTextMeta(work.ownText.confirmedAt) : `pp. ${work.work.page_start}–${work.work.page_end}`} · ${result.chunkCount} stored passages · ${result.characterCount.toLocaleString()} characters`
		}),
		notice ?? null,
		paragraphElements.length > 0 ? el("article", { className: "reading-text" }, paragraphElements) : message("This work has no stored text yet.")
	]);
}
function paragraphsWithHeads(text, heads) {
	const out = [];
	let start = 0;
	for (const paragraph of text.split("\n\n")) {
		const end = start + paragraph.length;
		if (paragraph.trim().length > 0) {
			const p = el("p", {});
			let cut = 0;
			for (const head of heads.filter((h) => h.at >= start && (h.at < end || h.page === null && h.at === end))) {
				p.append(document.createTextNode(paragraph.slice(cut, head.at - start)));
				p.append(el("span", {
					className: head.page === null ? "reading-page-head reading-page-note" : "reading-page-head",
					title: head.page === null ? "A note at the foot of the page, left out of the text" : `Page ${head.page} begins on this line.${head.text ? ` Its page head, stored as “${head.text}”, is left out of the text.` : ""}`,
					dataset: {
						page: head.page ?? "",
						head: head.text
					},
					attrs: { "aria-hidden": "true" }
				}));
				cut = head.at - start;
			}
			p.append(document.createTextNode(paragraph.slice(cut)));
			out.push(p);
		}
		start = end + 2;
	}
	return out;
}
var NotOpened = class extends Error {};
const hex = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
async function fingerprint(bytes) {
	return hex(await crypto.subtle.digest("SHA-256", bytes));
}
function headerOf(bytes) {
	const end = bytes.subarray(0, 1e3).indexOf(10);
	if (end < 0) return null;
	try {
		const header = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
		return header.annotaReader === "library" && Number.isInteger(header.format) ? {
			header,
			from: end + 1
		} : null;
	} catch {
		return null;
	}
}
async function openLibraryFile(bytes) {
	const found = headerOf(bytes);
	if (!found) throw new NotOpened("This is not an Annota library file. Choose the one named “Annota library.annota”.");
	const { header, from } = found;
	if (header.format > 1) throw new NotOpened("This library file was written by a newer Annota than this app understands. Connect to the internet, close this app fully and open it again, so that it can update.");
	if (header.format < 1) throw new NotOpened("This library file was written by an older Annota. On the laptop, open Annota and choose Status, “iPad…”, “Update now”, then open the new file here.");
	const body = bytes.subarray(from);
	if (body.length !== header.size || await fingerprint(body) !== header.sha256) throw new NotOpened("This library file has not arrived whole. Wait a minute for Google Drive to finish, then open it again.");
	const text = await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
	return JSON.parse(text);
}
function rawOffsets(story) {
	const total = story.runs.reduce((sum, [length]) => sum + length, 0);
	const out = new Int32Array(total);
	let i = 0;
	for (const [length, first, step] of story.runs) for (let k = 0; k < length; k++) out[i++] = first + k * step;
	return out;
}
function keptRange(raw, start, end) {
	let from = -1;
	let to = -1;
	for (let i = Math.max(0, start); i < Math.min(raw.length, end); i++) {
		if (raw[i] < 0) continue;
		if (from < 0) from = raw[i];
		to = raw[i] + 1;
	}
	if (from < 0) return null;
	const inside = (r) => r >= from && r < to;
	const first = raw.findIndex(inside);
	return first < 0 ? null : {
		start: first,
		end: raw.findLastIndex(inside) + 1
	};
}
const oneSpace = (text) => text.replace(/\s+/g, " ").trim();
function pageAt(story, at) {
	let page = null;
	for (const head of story.heads) if (head.page !== null && head.at <= at) page = head.page;
	if (page !== null) return page;
	const first = story.heads.find((h) => h.page !== null)?.page;
	return first && /^\d+$/.test(first) && Number(first) > 1 ? String(Number(first) - 1) : null;
}
const stands = (mark, story) => story.text.slice(mark.start, mark.end) === mark.words;
async function marksFile(own, made) {
	const marks = JSON.stringify(own.map((o) => o.mark));
	const file = {
		annotaReader: "marks",
		format: 1,
		made: made.toISOString(),
		count: own.length,
		sha256: await fingerprint(new TextEncoder().encode(marks)),
		marks
	};
	const two = (n) => String(n).padStart(2, "0");
	return {
		name: `Annota marks ${made.getFullYear()}-${two(made.getMonth() + 1)}-${two(made.getDate())} ${two(made.getHours())}.${two(made.getMinutes())}.${two(made.getSeconds())}.json`,
		text: JSON.stringify(file)
	};
}
function stillWaiting(own, received) {
	const had = new Map(received.map(([id, revision, as]) => [id, {
		revision,
		as
	}]));
	const arrived = own.filter((o) => (had.get(o.mark.id)?.revision ?? 0) >= o.mark.revision);
	return {
		arrived,
		waiting: own.filter((o) => !arrived.includes(o)),
		listed: arrived.filter((o) => had.get(o.mark.id)?.as === "listed").length
	};
}
const letters = (text) => text.replace(/[\s\u00AD\u200B\uFEFF]+/g, "");
function paragraphsOf(container) {
	return Array.from(container.querySelectorAll(".reading-text > p"));
}
function chosenWords(container, text) {
	const selection = window.getSelection();
	if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
	const range = selection.getRangeAt(0);
	const article = container.querySelector(".reading-text");
	if (!article || !range.intersectsNode(article)) return null;
	const paragraphs = paragraphsOf(container);
	let start = placeInText(paragraphs, range.startContainer, range.startOffset);
	let end = placeInText(paragraphs, range.endContainer, range.endOffset);
	while (end > start && /\s/.test(text[end - 1])) end--;
	while (start < end && /\s/.test(text[start])) start++;
	if (end <= start) return null;
	const words = text.slice(start, end);
	const said = selection.toString();
	return {
		start,
		end,
		words,
		differs: letters(said) === letters(words) ? null : said.trim()
	};
}
const NAME = "annota-reader";
const VERSION = 1;
let opening = null;
function open$1() {
	return opening ??= new Promise((resolve, reject) => {
		const asked = indexedDB.open(NAME, VERSION);
		asked.onupgradeneeded = () => {
			for (const table of [
				"facts",
				"stories",
				"marks"
			]) if (!asked.result.objectStoreNames.contains(table)) asked.result.createObjectStore(table);
		};
		asked.onsuccess = () => {
			asked.result.onclose = () => opening = null;
			resolve(asked.result);
		};
		asked.onerror = () => {
			opening = null;
			reject(asked.error ?? /* @__PURE__ */ new Error("The iPad would not open its storage"));
		};
	});
}
async function write(tables, act) {
	const db = await open$1();
	await new Promise((resolve, reject) => {
		const t = db.transaction(tables, "readwrite", { durability: "strict" });
		t.oncomplete = () => resolve();
		t.onabort = t.onerror = () => reject(t.error ?? /* @__PURE__ */ new Error("The iPad did not store it"));
		act(t);
	});
}
async function read(table, ask) {
	const db = await open$1();
	return new Promise((resolve, reject) => {
		const asked = ask(db.transaction(table).objectStore(table));
		asked.onsuccess = () => resolve(asked.result);
		asked.onerror = () => reject(asked.error ?? /* @__PURE__ */ new Error("The iPad could not read its storage"));
	});
}
const shelf$1 = () => read("facts", (s) => s.get("shelf"));
const story = (key) => read("stories", (s) => s.get(key));
const ownMarks = () => read("marks", (s) => s.getAll());
const fact = (name) => read("facts", (s) => s.get(name));
const saveFact = (name, value) => write(["facts"], (t) => void t.objectStore("facts").put(value, name));
const keepMarks = (marks) => write(["marks"], (t) => {
	for (const m of marks) t.objectStore("marks").put(m, m.mark.id);
});
const dropMark = (id) => write(["marks"], (t) => void t.objectStore("marks").delete(id));
async function replaceLibrary(library) {
	const { arrived, waiting, listed } = stillWaiting(await ownMarks(), library.received);
	const { books, ...rest } = library;
	const shelved = {
		...rest,
		books: books.map((b) => ({
			...b,
			stories: b.stories.map(({ text: _t, runs: _r, heads: _h, ...s }) => s)
		}))
	};
	await write([
		"facts",
		"stories",
		"marks"
	], (t) => {
		const stories = t.objectStore("stories");
		stories.clear();
		for (const b of books) for (const s of b.stories) stories.put(s, s.key);
		t.objectStore("facts").put(shelved, "shelf");
		for (const m of arrived) t.objectStore("marks").delete(m.mark.id);
	});
	return {
		arrived: arrived.length,
		listed,
		waiting: waiting.length
	};
}
const top = requireElement("top");
const page = requireElement("page");
const bar = requireElement("bar");
let shelf = null;
let own = [];
let open = null;
let chosen = null;
let lastTag = null;
let busy = false;
const said = (error) => error instanceof Error ? error.message : String(error);
const day = (iso) => new Date(iso).toLocaleDateString("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric"
});
const clock = (iso) => new Date(iso).toLocaleTimeString("en-GB", {
	hour: "2-digit",
	minute: "2-digit"
});
const n = (count, one, many) => `${count.toLocaleString("en-GB")} ${count === 1 ? one : many}`;
const words = (text) => n(text.trim().split(/\s+/).length, "word", "words");
const button = (text, className, act) => el("button", {
	className,
	text,
	attrs: { type: "button" },
	onClick: act
});
function short(text) {
	const one = oneSpace(text);
	return one.length <= 130 ? one : `${one.slice(0, 60).trimEnd()} … ${one.slice(-60).trimStart()}`;
}
function marksToPaint() {
	if (!open) return [];
	const { story, numbers } = open;
	numbers.clear();
	const painted = (id, m, color) => ({
		id,
		documentId: 0,
		selectedText: "",
		charStart: 0,
		charEnd: 0,
		resolved: true,
		displayStart: m.start,
		displayEnd: m.end,
		reason: null,
		citationLabel: null,
		color,
		createdAt: ""
	});
	return [...own.filter((o) => !o.mark.removed && o.mark.story === story.key && stands(o.mark, story)).map((o, i) => {
		numbers.set(-1 - i, o.mark.id);
		return painted(-1 - i, o.mark, tagOf(o.mark.tagId)?.color ?? null);
	}), ...story.marks.map((m) => painted(m.id, m, m.color))];
}
const tagOf = (id) => shelf?.tags.find((t) => t.id === id) ?? null;
function drawStory() {
	if (!open) return;
	const { story, book } = open;
	const work = {
		work: {
			title: story.title,
			page_start: story.pages?.[0] ?? 0,
			page_end: story.pages?.[1] ?? 0
		},
		label: "",
		volumeLabel: book.title,
		ownText: story.ownText
	};
	renderReadingText(page, work, {
		text: story.text,
		chunkCount: story.passages,
		characterCount: story.text.length,
		pageHeads: story.heads
	});
	paintHighlights(page, marksToPaint());
}
function repaint() {
	const y = window.scrollY;
	drawStory();
	window.scrollTo(0, y);
}
const ruled = /* @__PURE__ */ new Set();
function dot(color) {
	const key = color ? colorKey(color) : null;
	const sheet = document.styleSheets[0];
	if (key && sheet && !ruled.has(key)) {
		sheet.insertRule(`.tag-dot[data-color="${key}"] { background: #${key}; }`, sheet.cssRules.length);
		ruled.add(key);
	}
	return el("span", {
		className: "tag-dot",
		dataset: { color: key ?? "" },
		attrs: { "aria-hidden": "true" }
	});
}
function showBar(parts) {
	render(bar, parts);
	bar.hidden = false;
}
function hideBar() {
	bar.hidden = true;
	render(bar, null);
}
const line = (text, kind) => el("p", {
	className: `bar-note bar-${kind}`,
	text,
	attrs: { role: "status" }
});
const quote = (text) => el("p", { className: "bar-words" }, [el("span", {
	className: "bar-quote",
	text: `“${short(text)}”`
}), ` ${words(text)}`]);
const buttons = (...list) => el("div", { className: "bar-buttons" }, list);
function tagButtons(act) {
	const tags = [...shelf?.tags ?? []].sort((a, b) => Number(b.id === lastTag) - Number(a.id === lastTag));
	return el("div", { className: "bar-tags" }, tags.length === 0 ? message("There are no tags in this library yet. Make one on the laptop.") : tags.map((t) => el("button", {
		className: "bar-tag",
		attrs: { type: "button" },
		onClick: () => act(t)
	}, [dot(t.color), t.name])));
}
function barForSelection(note) {
	if (!chosen) return hideBar();
	if (chosen.differs !== null) return showBar([line(`Not kept. Safari says you selected “${short(chosen.differs)}”, and Annota reads “${short(chosen.words)}”. Select it again.`, "refused")]);
	showBar([
		note ? line(note, "refused") : null,
		quote(chosen.words),
		tagButtons((t) => void make(t))
	]);
}
async function change(act) {
	if (busy) return false;
	busy = true;
	try {
		await act();
		own = await ownMarks();
		prepareFile();
		return true;
	} catch (error) {
		showBar([line(`Not kept: the iPad could not store it (${said(error)}). Nothing was changed.`, "refused")]);
		return false;
	} finally {
		busy = false;
	}
}
async function make(tag) {
	if (!open || !chosen || !shelf) return;
	const { story, book, raw } = open;
	const asked = chosen;
	const kept = keptRange(raw, asked.start, asked.end);
	if (!kept) return barForSelection(raw.length === 0 ? "Not kept: this text can be read here but not marked." : "Not kept: Annota cannot mark this by itself. Select a word or two more.");
	const keeps = story.text.slice(kept.start, kept.end);
	if (oneSpace(keeps) !== oneSpace(asked.words)) {
		chosen = {
			...kept,
			words: keeps,
			differs: null
		};
		return barForSelection("Not kept yet: here Annota can keep only the words now shown. Choose the tag again to keep them.");
	}
	const at = (/* @__PURE__ */ new Date()).toISOString();
	const mark = {
		id: crypto.randomUUID(),
		revision: 1,
		removed: false,
		projectId: shelf.project.id,
		bookId: book.id,
		bookTitle: book.title,
		fingerprint: book.fingerprint,
		story: story.key,
		storyTitle: story.title,
		version: story.version,
		page: pageAt(story, asked.start),
		start: asked.start,
		end: asked.end,
		words: asked.words,
		tagId: tag.id,
		tagName: tag.name,
		note: "",
		madeAt: at,
		changedAt: at
	};
	if (!await change(() => keepMarks([{
		mark,
		sent: null
	}]))) return;
	lastTag = tag.id;
	saveFact("lastTag", tag.id);
	chosen = null;
	window.getSelection()?.removeAllRanges();
	repaint();
	barAfter(mark, `Kept on this iPad under “${tag.name}”`, () => remove(mark.id));
}
function barAfter(mark, what, undo) {
	showBar([
		line(what, "saved"),
		quote(mark.words),
		buttons(mark.removed ? null : button(mark.note ? "Change the note" : "Add a note", "bar-button", () => writeNote(mark.id)), button("Undo", "bar-button", () => void undo()))
	]);
}
const ownOf = (id) => own.find((o) => o.mark.id === id) ?? null;
async function revise(id, changes, what) {
	const before = ownOf(id);
	if (!before) return;
	const revision = before.sent !== null && before.sent >= before.mark.revision ? before.mark.revision + 1 : before.mark.revision;
	const mark = {
		...before.mark,
		...changes,
		revision,
		changedAt: (/* @__PURE__ */ new Date()).toISOString()
	};
	if (!await change(() => keepMarks([{
		mark,
		sent: before.sent
	}]))) return;
	repaint();
	const back = {
		tagId: before.mark.tagId,
		tagName: before.mark.tagName,
		note: before.mark.note,
		removed: before.mark.removed
	};
	barAfter(mark, what, () => revise(id, back, "Undone"));
}
async function remove(id) {
	const before = ownOf(id);
	if (!before) return;
	if (before.sent !== null) return revise(id, { removed: true }, "Removed on this iPad");
	if (!await change(() => dropMark(id))) return;
	repaint();
	showBar([
		line("Removed", "plain"),
		quote(before.mark.words),
		buttons(button("Undo", "bar-button", () => void (async () => {
			if (!await change(() => keepMarks([before]))) return;
			repaint();
			barForOwn(id);
		})()))
	]);
}
function barForOwn(id) {
	const found = ownOf(id);
	if (!found) return hideBar();
	const { mark } = found;
	showBar([
		el("p", { className: "bar-note bar-plain" }, [dot(tagOf(mark.tagId)?.color ?? null), ` ${mark.tagName}. Made on this iPad, waiting for the laptop.`]),
		quote(mark.words),
		mark.note ? el("p", {
			className: "bar-their-note",
			text: mark.note
		}) : null,
		buttons(button(mark.note ? "Change the note" : "Add a note", "bar-button", () => writeNote(id)), button("Change the tag", "bar-button", () => showBar([quote(mark.words), tagButtons((t) => void revise(id, {
			tagId: t.id,
			tagName: t.name
		}, `Now under “${t.name}”`))])), button("Remove", "bar-button", () => void remove(id)))
	]);
}
function barForLaptop(mark) {
	showBar([el("p", { className: "bar-note bar-plain" }, [dot(mark.color), ` ${tagOf(mark.tagId)?.name ?? "No tag"}. On the laptop: change it there.`]), mark.note ? el("p", {
		className: "bar-their-note",
		text: mark.note
	}) : null]);
}
function writeNote(id) {
	const found = ownOf(id);
	if (!found) return;
	const box = el("textarea", {
		className: "note-box",
		attrs: {
			rows: "4",
			"aria-label": "Your note"
		}
	});
	box.value = found.mark.note;
	let writing = 0;
	box.addEventListener("input", () => {
		window.clearTimeout(writing);
		writing = window.setTimeout(() => void saveFact("unkeptNote", {
			id,
			text: box.value
		}).catch(() => void 0), 400);
	});
	const done = () => {
		window.clearTimeout(writing);
		saveFact("unkeptNote", null).catch(() => void 0);
	};
	showBar([
		quote(found.mark.words),
		box,
		buttons(button("Keep the note", "bar-button bar-main", () => void (async () => {
			await revise(id, { note: box.value.trim() }, box.value.trim() ? "Note kept on this iPad" : "The note was removed");
			if (ownOf(id)?.mark.note === box.value.trim()) done();
		})()), button("Cancel", "bar-button", () => {
			done();
			barForOwn(id);
		}))
	]);
	box.focus();
}
const view = window.visualViewport;
const lift = () => {
	if (view) bar.style.bottom = `${Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))}px`;
};
view?.addEventListener("resize", lift);
view?.addEventListener("scroll", lift);
let settle = 0;
let onBar = false;
document.addEventListener("selectionchange", () => {
	window.clearTimeout(settle);
	settle = window.setTimeout(() => {
		if (!open || busy || bar.contains(document.activeElement)) return;
		const now = chosenWords(page, open.story.text);
		if (now) {
			chosen = now;
			barForSelection();
		} else if (chosen && !onBar) {
			chosen = null;
			hideBar();
		}
	}, 250);
});
bar.addEventListener("pointerdown", () => onBar = true);
document.addEventListener("pointerup", () => window.setTimeout(() => onBar = false, 600));
document.addEventListener("pointercancel", () => onBar = false);
bar.addEventListener("mousedown", (event) => {
	if (!(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
});
page.addEventListener("click", (event) => {
	if (!open || chosen || busy || bar.querySelector(".note-box")) return;
	const mark = event.target instanceof HTMLElement ? event.target.closest(".highlight-mark") : null;
	const number = Number(mark?.dataset.highlightId);
	if (!mark) return hideBar();
	const id = open.numbers.get(number);
	if (id) return barForOwn(id);
	const theirs = open.story.marks.find((m) => m.id === number);
	if (theirs) barForLaptop(theirs);
});
function placeAtTop() {
	const paragraphs = paragraphsOf(page);
	const line = 60;
	const first = paragraphs.find((p) => p.getBoundingClientRect().bottom > line);
	if (!first) return 0;
	const box = first.getBoundingClientRect();
	const at = document.caretRangeFromPoint(box.left + 4, Math.max(box.top + 8, 68));
	return at && first.contains(at.startContainer) ? placeInText(paragraphs, at.startContainer, at.startOffset) : placeInText(paragraphs, first, 0);
}
function scrollToPlace(at) {
	if (at <= 0) return window.scrollTo(0, 0);
	let start = 0;
	for (const p of paragraphsOf(page)) {
		const length = p.textContent?.length ?? 0;
		if (at <= start + length) {
			const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
			let left = at - start;
			for (let node = walker.nextNode(); node; node = walker.nextNode()) {
				if (left <= node.data.length) {
					const range = document.createRange();
					range.setStart(node, Math.min(left, Math.max(0, node.data.length - 1)));
					range.setEnd(node, Math.min(left + 1, node.data.length));
					return window.scrollTo(0, window.scrollY + range.getBoundingClientRect().top - 72);
				}
				left -= node.data.length;
			}
			return;
		}
		start += length + 2;
	}
}
let telling = 0;
function keepPlace() {
	window.clearTimeout(telling);
	if (!open) return Promise.resolve();
	const place = {
		key: open.story.key,
		at: placeAtTop()
	};
	return saveFact("place", place).then(() => saveFact(`place ${place.key}`, place.at)).catch(() => void 0);
}
window.addEventListener("scroll", () => {
	window.clearTimeout(telling);
	telling = window.setTimeout(() => void keepPlace(), 700);
}, { passive: true });
document.addEventListener("visibilitychange", () => {
	if (document.visibilityState === "hidden") keepPlace();
});
async function openStory(key, at) {
	const book = shelf?.books.find((b) => b.stories.some((s) => s.key === key));
	const story$2 = await story(key);
	if (!book || !story$2) return drawFront("That story is not in this library.");
	open = {
		story: story$2,
		book,
		raw: rawOffsets(story$2),
		numbers: /* @__PURE__ */ new Map()
	};
	chosen = null;
	hideBar();
	render(top, [button("‹ Library", "top-back", () => void leaveStory()), el("span", {
		className: "top-title",
		text: story$2.title
	})]);
	top.hidden = false;
	drawStory();
	await document.fonts.ready;
	scrollToPlace(at ?? await fact(`place ${key}`) ?? 0);
	await keepPlace();
}
async function leaveStory() {
	await keepPlace();
	await drawFront();
}
let ready = null;
async function prepareFile() {
	ready = null;
	if (own.length === 0) return;
	const now = own;
	const made = await marksFile(now, /* @__PURE__ */ new Date());
	if (now === own) ready = {
		file: new File([made.text], made.name, { type: "application/json" }),
		revisions: new Map(now.map((o) => [o.mark.id, o.mark.revision]))
	};
}
async function send() {
	if (!ready) return;
	const { file, revisions } = ready;
	if (!navigator.canShare?.({ files: [file] })) return drawFront("This iPad did not offer to share a file, so nothing was sent. Your marks are still here.");
	try {
		await navigator.share({ files: [file] });
	} catch (error) {
		if (error instanceof DOMException && error.name === "AbortError") return drawFront("Nothing was sent. Your marks are still here.");
		return drawFront(`Nothing was sent (${said(error)}). Your marks are still here.`);
	}
	await keepMarks(own.filter((o) => revisions.has(o.mark.id)).map((o) => ({
		...o,
		sent: Math.max(o.sent ?? 0, revisions.get(o.mark.id))
	})));
	await saveFact("sentAt", (/* @__PURE__ */ new Date()).toISOString());
	own = await ownMarks();
	await prepareFile();
	await drawFront("Sent, if you saved it in the Annota Reader folder of your Google Drive.");
}
async function openLibrary(file) {
	await drawFront("Opening the library file…");
	try {
		const library = await openLibraryFile(new Uint8Array(await file.arrayBuffer()));
		if (shelf && library.project.id === shelf.project.id && library.made < shelf.made) throw new NotOpened(`This library file is older (${day(library.made)}, ${clock(library.made)}) than the library already here (${day(shelf.made)}, ${clock(shelf.made)}), so it was not opened.`);
		const { arrived, listed } = await replaceLibrary(library);
		navigator.storage?.persist?.().catch(() => false);
		shelf = await shelf$1() ?? null;
		own = await ownMarks();
		await prepareFile();
		await drawFront(`The library is on this iPad now.${arrived ? ` The laptop has received ${n(arrived, "mark", "marks")}${listed ? `; ${listed} could not be placed and ${listed === 1 ? "is" : "are"} listed there, under Status, “iPad…”` : ""}.` : ""}`);
	} catch (error) {
		const kept = shelf ? " The library you had is unchanged." : "";
		await drawFront((error instanceof NotOpened ? error.message : `The library file could not be opened (${said(error)}).`) + kept);
	}
}
function picker(text, className) {
	const input = el("input", {
		className: "file-input",
		attrs: {
			type: "file",
			"aria-label": text
		}
	});
	input.addEventListener("change", () => {
		const file = input.files?.[0];
		if (file) openLibrary(file);
	});
	return el("label", { className: `${className} file-label` }, [text, input]);
}
async function waitingLines() {
	if (own.length === 0) return el("p", {
		className: "front-line",
		text: "No marks are waiting for the laptop."
	});
	const sentAt = await fact("sentAt");
	const unsent = own.filter((o) => o.sent === null || o.sent < o.mark.revision).length;
	const sent = own.length - unsent;
	return el("div", { className: "front-waiting" }, [
		el("p", {
			className: "front-line front-strong",
			text: `${n(own.length, "mark is", "marks are")} waiting for the laptop.`
		}),
		sent > 0 && sentAt ? el("p", {
			className: "front-line",
			text: `${sent === own.length ? sent === 1 ? "It was" : "They were" : `${sent} ${sent === 1 ? "was" : "were"}`} sent on ${day(sentAt)} at ${clock(sentAt)}, and stay${sent === 1 ? "s" : ""} here until a newer library says the laptop has ${sent === 1 ? "it" : "them"}.`
		}) : null,
		button("Send marks", "front-button front-main", () => void send())
	]);
}
const openBooks = /* @__PURE__ */ new Set();
async function drawFront(note) {
	open = null;
	chosen = null;
	hideBar();
	top.hidden = true;
	const parts = [el("h1", {
		className: "front-title",
		text: "Annota Reader"
	})];
	if (note) parts.push(el("p", {
		className: "front-note",
		text: note,
		attrs: { role: "status" }
	}));
	parts.push(el("div", { className: "front-newer" }, newerLine()));
	if (!shelf) {
		render(page, [
			...parts,
			el("p", {
				className: "front-line",
				text: "There is no library on this iPad yet. Open the file “Annota library.annota” from the Annota Reader folder in your Google Drive."
			}),
			picker("Open the library file", "front-button front-main"),
			el("p", {
				className: "front-small front-offline",
				text: offline
			})
		]);
		return;
	}
	const held = shelf;
	const place = await fact("place");
	const from = place && held.books.find((b) => b.stories.some((s) => s.key === place.key));
	const story$1 = from?.stories.find((s) => s.key === place.key);
	if (from && story$1) {
		const whole = await story(story$1.key);
		const at = whole ? pageAt(whole, place.at) : null;
		parts.push(el("button", {
			className: "front-continue",
			attrs: { type: "button" },
			onClick: () => void openStory(place.key, place.at)
		}, [
			el("span", {
				className: "front-small",
				text: "Continue reading"
			}),
			el("span", {
				className: "front-story",
				text: story$1.title
			}),
			el("span", {
				className: "front-small",
				text: [from.title === story$1.title ? null : from.title, at ? `p. ${at}` : null].filter(Boolean).join(" · ")
			})
		]));
	}
	parts.push(await waitingLines());
	const grouped = new Set(held.groups.flatMap((g) => g.books));
	const sections = [...held.groups.map((g) => ({
		name: g.name,
		books: held.books.filter((b) => g.books.includes(b.id))
	})), {
		name: held.groups.length ? "Not in a group" : "Books",
		books: held.books.filter((b) => !grouped.has(b.id))
	}];
	for (const s of sections) if (s.books.length > 0) parts.push(el("h2", {
		className: "front-group",
		text: s.name
	}), el("div", { className: "front-books" }, s.books.map(bookEntry)));
	parts.push(el("div", { className: "front-foot" }, [
		el("p", {
			className: "front-line",
			text: `Library written on the laptop on ${day(held.made)} at ${clock(held.made)}.`
		}),
		picker("Open a newer library", "front-button"),
		el("p", {
			className: "front-small front-offline",
			text: offline
		}),
		el("p", {
			className: "front-small",
			text: "Deleting this app’s icon also deletes marks that have not been sent."
		})
	]));
	render(page, parts);
	window.scrollTo(0, 0);
}
function bookEntry(book) {
	const list = el("div", { className: "front-stories" });
	const fill = () => {
		const shown = openBooks.has(book.id);
		head.setAttribute("aria-expanded", String(shown));
		render(list, shown ? book.stories.map((s) => el("button", {
			className: "front-row",
			attrs: { type: "button" },
			onClick: () => void openStory(s.key, null)
		}, [s.title])) : null);
	};
	const only = book.stories.length === 1 ? book.stories[0] : null;
	const head = el("button", {
		className: "front-book",
		attrs: { type: "button" },
		onClick: () => {
			if (only) return void openStory(only.key, null);
			if (!openBooks.delete(book.id)) openBooks.add(book.id);
			fill();
		}
	}, [el("span", {
		className: "front-book-title",
		text: book.title
	}), el("span", {
		className: "front-small",
		text: [only ? null : n(book.stories.length, "story", "stories"), book.proofread ? "Proofread" : null].filter(Boolean).join(" · ")
	})]);
	if (!only) fill();
	return el("div", { className: "front-entry" }, [head, list]);
}
let offline = "Getting ready to work without the internet…";
let newVersion = null;
const newerLine = () => newVersion ? el("p", { className: "front-line" }, ["A new version of this app is ready. ", button("Use it now", "front-link", useNewVersion)]) : null;
function useNewVersion() {
	navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
	newVersion?.postMessage("use the new version");
}
async function keepApp() {
	const tell = () => {
		const kept = page.querySelector(".front-offline");
		const newer = page.querySelector(".front-newer");
		if (kept) kept.textContent = offline;
		if (newer) render(newer, newerLine());
	};
	if (!("serviceWorker" in navigator)) return void (offline = "This iPad cannot keep the app for use without the internet.");
	try {
		const kept = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
		const watch = (w) => {
			const look = () => {
				if (w && w.state === "installed" && navigator.serviceWorker.controller) {
					newVersion = w;
					tell();
				}
			};
			w?.addEventListener("statechange", look);
			look();
		};
		watch(kept.waiting ?? kept.installing);
		kept.addEventListener("updatefound", () => watch(kept.installing));
		await navigator.serviceWorker.ready;
		offline = "This app works without the internet.";
		tell();
	} catch (error) {
		offline = navigator.serviceWorker.controller ? "This app works without the internet." : `The app could not be kept on this iPad yet (${said(error)}). Connect to the internet and open it again.`;
		tell();
	}
}
function askForHomeScreen() {
	render(page, [
		el("h1", {
			className: "front-title",
			text: "Annota Reader"
		}),
		el("p", {
			className: "front-line",
			text: "Put this on your Home Screen, then open it from its icon:"
		}),
		el("ol", { className: "front-steps" }, [
			el("li", { text: "Tap the Share button at the top of Safari: a square with an arrow pointing up." }),
			el("li", { text: "Scroll down the list and tap “Add to Home Screen”, then “Add”." }),
			el("li", { text: "Close Safari and tap the Annota Reader icon." })
		])
	]);
}
async function begin() {
	if (!(navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches)) return askForHomeScreen();
	render(page, message("Opening…"));
	try {
		shelf = await shelf$1() ?? null;
		own = await ownMarks();
		lastTag = await fact("lastTag") ?? null;
		await prepareFile();
		await drawFront();
		const unkept = await fact("unkeptNote");
		const found = unkept ? ownOf(unkept.id) : null;
		if (unkept && found && unkept.text.trim() && unkept.text !== found.mark.note) {
			await openStory(found.mark.story, found.mark.start);
			writeNote(unkept.id);
			const box = bar.querySelector(".note-box");
			if (box) box.value = unkept.text;
		}
	} catch (error) {
		render(page, message(`The iPad could not open what is stored for this app (${said(error)}). Close the app fully and open it again.`, "error"));
	}
	await keepApp();
}
begin();
