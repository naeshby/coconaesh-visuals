import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { allowIndexing, siteUrl } from "../../config/seo";
import {
  buildPageMeta,
  buildStructuredData,
  serializeJsonLd,
} from "../../seo/meta";
import { getPageSeo } from "../../seo/page-seo";

/**
 * Renders the head tags for the current route. React 19 moves <meta> and
 * <link> elements into <head>. Elements are keyed by path so they are
 * replaced cleanly on navigation. Routes missing from the route table (the
 * 404 page, development pages) are always noindex with no canonical URL.
 *
 * The head tags are rendered only after mounting. Prerendered HTML carries
 * its own copy of them (marked data-prerendered); once React is running it
 * removes those so every tag exists exactly once. The JSON-LD script is part
 * of the page body, so it renders immediately and matches the server HTML.
 */
export default function Seo() {
  const { pathname } = useLocation();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    document.head
      .querySelectorAll("[data-prerendered]")
      .forEach((element) => element.remove());
    setMounted(true);
  }, []);

  const page = getPageSeo(pathname);
  const path = page.path;
  const context = { siteUrl, allowIndexing };

  return (
    <>
      {mounted
        ? buildPageMeta(page, context).map((tag) => {
            if (tag.kind === "link") {
              return (
                <link key={`${path}|${tag.rel}`} rel={tag.rel} href={tag.href} />
              );
            }
            return (
              <meta
                key={`${path}|${tag.name ?? tag.property}`}
                name={tag.name}
                property={tag.property}
                content={tag.content}
              />
            );
          })
        : null}
      {path === "/" ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd(buildStructuredData(context)),
          }}
        />
      ) : null}
    </>
  );
}