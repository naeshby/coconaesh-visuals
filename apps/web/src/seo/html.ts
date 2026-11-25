import type { HeadTag } from "./meta";

// Pure helpers for writing prerendered HTML. No React and no browser APIs.

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Head tags written into prerendered HTML carry data-prerendered, so the
 * running app (the Seo component) can replace them with its own copies.
 */
export function headTagToHtml(tag: HeadTag): string {
  if (tag.kind === "link") {
    return `<link rel="${escapeHtml(tag.rel)}" href="${escapeHtml(tag.href)}" data-prerendered="seo" />`;
  }
  const attribute =
    tag.name !== undefined
      ? `name="${escapeHtml(tag.name)}"`
      : `property="${escapeHtml(tag.property ?? "")}"`;
  return `<meta ${attribute} content="${escapeHtml(tag.content)}" data-prerendered="seo" />`;
}

function replaceOnce(
  source: string,
  pattern: RegExp,
  replacement: string,
  label: string,
): string {
  const matches = source.match(new RegExp(pattern.source, "g"));
  if (matches?.length !== 1) {
    throw new Error(
      `Prerender template problem: expected exactly one ${label}, found ${matches?.length ?? 0}. Run the client build again before prerendering.`,
    );
  }
  // A function replacement stops "$" sequences in the markup being interpreted.
  return source.replace(pattern, () => replacement);
}

export interface PrerenderedPage {
  /** Plain text for the <title> element. */
  readonly title: string;
  /** Pre-built head tags, one per line. */
  readonly headTags: string;
  /** The rendered application markup. */
  readonly body: string;
  /** Which page the markup is for, so the browser knows when to hydrate. */
  readonly marker: string;
}

/**
 * Writes a rendered page into the built index.html: replaces the title, adds
 * head tags before </head>, and fills the empty root element. Throws if the
 * template is not the empty one the client build produces.
 */
export function injectPage(template: string, page: PrerenderedPage): string {
  let html = replaceOnce(
    template,
    /<title>[^<]*<\/title>/,
    `<title>${escapeHtml(page.title)}</title>`,
    "<title> element",
  );
  html = replaceOnce(
    html,
    /<\/head>/,
    `    ${page.headTags}\n  </head>`,
    "</head> tag",
  );
  return replaceOnce(
    html,
    /<div id="root"><\/div>/,
    `<div id="root" data-prerender="${escapeHtml(page.marker)}">${page.body}</div>`,
    'empty <div id="root">',
  );
}
