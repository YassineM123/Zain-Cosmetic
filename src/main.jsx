import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

import aboutHtml from "./framer-export/html/about-44b3dd6a90.html?raw";
import blogHtml from "./framer-export/html/blog-bb2b9dd568.html?raw";
import blogBringingHtml from "./framer-export/html/blog_bringing-you-luxurious-skincare-inspired-by-nature_E2_80_99s-finest-ingredients-3743d71088.html?raw";
import blogCaringHtml from "./framer-export/html/blog_caring-for-your-skin-with-sustainable-and-eco-friendly-skincare-solutions-88bb8b329e.html?raw";
import blogDesignedHtml from "./framer-export/html/blog_designed-to-keep-your-skin-balanced-fresh-and-naturally-beautiful-73f138339e.html?raw";
import blogNourishingHtml from "./framer-export/html/blog_nourishing-your-skin-with-the-power-of-pure-natural-ingredients-e281c0555f.html?raw";
import blogScienceHtml from "./framer-export/html/blog_where-nature-meets-science-for-healthy-glowing-skin-a6c16a5246.html?raw";
import contactHtml from "./framer-export/html/contact-fa6f939965.html?raw";
import homeHtml from "./framer-export/html/index-8a8eb468df.html?raw";
import refundHtml from "./framer-export/html/refund-policy-950df51b3a.html?raw";
import conditionerHtml from "./framer-export/html/shop_argan-oil-lavender-conditioner-30-ml-ba8243d759.html?raw";
import shampooHtml from "./framer-export/html/shop_argan-oil-lavender-shampoo-30-ml-8ac6190bab.html?raw";
import allCategoryHtml from "./framer-export/html/shop_categories_all-6ad25c782b.html?raw";
import bodyWashCategoryHtml from "./framer-export/html/shop_categories_body-wash-faad5fed58.html?raw";
import faceCreamCategoryHtml from "./framer-export/html/shop_categories_face-cream-2cf0186260.html?raw";
import faceOilCategoryHtml from "./framer-export/html/shop_categories_face-oil-83c7bfb558.html?raw";
import faceScrubCategoryHtml from "./framer-export/html/shop_categories_face-scrub-f83320f990.html?raw";
import faceSerumCategoryHtml from "./framer-export/html/shop_categories_face-serum-91d8b0489a.html?raw";
import curryCreamHtml from "./framer-export/html/shop_curry-leaves-face-cream-30-ml-0831f75871.html?raw";
import bodyOilHtml from "./framer-export/html/shop_leafora-natural-body-oil-100ml-880f25ad33.html?raw";
import bodyCareHtml from "./framer-export/html/shop_natural-body-care-100-ml-fccf69332a.html?raw";
import serumHtml from "./framer-export/html/shop_natural-serum-for-woman-50-ml-31651f6695.html?raw";
import pentavitinHtml from "./framer-export/html/shop_pentavitin-hibiscus-shampoo-300-ml-e9372f7234.html?raw";
import scalpScrubHtml from "./framer-export/html/shop_tea-tree-oil-peppermint-scalp-scrub-50ml-cd9612f5fa.html?raw";
import termsHtml from "./framer-export/html/terms-conditions-f9ec13fd3c.html?raw";
import "./styles.css";

const FRAMER_ORIGIN = "https://next-principles-237866.framer.app";
const NAVIGATION_MESSAGE = "zain-cosmetic:navigate";

const pages = {
  "/": homeHtml,
  "/about": aboutHtml,
  "/blog": blogHtml,
  "/blog/bringing-you-luxurious-skincare-inspired-by-nature%E2%80%99s-finest-ingredients": blogBringingHtml,
  "/blog/bringing-you-luxurious-skincare-inspired-by-nature’s-finest-ingredients": blogBringingHtml,
  "/blog/caring-for-your-skin-with-sustainable-and-eco-friendly-skincare-solutions": blogCaringHtml,
  "/blog/designed-to-keep-your-skin-balanced-fresh-and-naturally-beautiful": blogDesignedHtml,
  "/blog/gentle-effective-skincare-inspired-by-nature-and-backed-by-care": blogHtml,
  "/blog/nourishing-your-skin-with-the-power-of-pure-natural-ingredients": blogNourishingHtml,
  "/blog/where-nature-meets-science-for-healthy-glowing-skin": blogScienceHtml,
  "/contact": contactHtml,
  "/refund-policy": refundHtml,
  "/shop/argan-oil-lavender-conditioner-30-ml": conditionerHtml,
  "/shop/argan-oil-lavender-shampoo-30-ml": shampooHtml,
  "/shop/categories/all": allCategoryHtml,
  "/shop/categories/body-wash": bodyWashCategoryHtml,
  "/shop/categories/face-cream": faceCreamCategoryHtml,
  "/shop/categories/face-oil": faceOilCategoryHtml,
  "/shop/categories/face-scrub": faceScrubCategoryHtml,
  "/shop/categories/face-serum": faceSerumCategoryHtml,
  "/shop/curry-leaves-face-cream-30-ml": curryCreamHtml,
  "/shop/leafora-natural-body-oil-100ml": bodyOilHtml,
  "/shop/natural-body-care-100-ml": bodyCareHtml,
  "/shop/natural-serum-for-woman-50-ml": serumHtml,
  "/shop/pentavitin-hibiscus-shampoo-300-ml": pentavitinHtml,
  "/shop/tea-tree-oil-peppermint-scalp-scrub-50ml": scalpScrubHtml,
  "/terms-conditions": termsHtml,
};

function normalizePath(pathname) {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  return pages[cleanPath] ? cleanPath : decodeURI(cleanPath);
}

function currentRoute() {
  return normalizePath(window.location.pathname);
}

function makeSrcDoc(html) {
  const navigationBridge = `
    <script>
      (() => {
        const appOrigin = "${window.location.origin}";
        const framerOrigin = "${FRAMER_ORIGIN}";
        const normalize = (href) => {
          try {
            const url = new URL(href, appOrigin);
            if (url.origin === framerOrigin) return url.pathname + url.search + url.hash;
            if (url.origin === appOrigin) return url.pathname + url.search + url.hash;
          } catch (_) {}
          return null;
        };

        document.addEventListener("click", (event) => {
          const link = event.target.closest && event.target.closest("a[href]");
          if (!link || link.target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          const route = normalize(link.getAttribute("href"));
          if (!route) return;
          event.preventDefault();
          window.parent.postMessage({ type: "${NAVIGATION_MESSAGE}", route }, appOrigin);
        }, true);
      })();
    </script>
  `;

  return html
    .replaceAll(FRAMER_ORIGIN, window.location.origin)
    .replace("</head>", `<base href="${window.location.origin}/" /></head>`)
    .replace("</body>", `${navigationBridge}</body>`);
}

function PreservedFramerPage() {
  const [route, setRoute] = useState(() => currentRoute());

  useEffect(() => {
    const onPopState = () => setRoute(currentRoute());
    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== NAVIGATION_MESSAGE) return;
      const nextUrl = new URL(event.data.route, window.location.origin);
      const nextRoute = normalizePath(nextUrl.pathname);
      window.history.pushState(null, "", nextUrl.pathname + nextUrl.search + nextUrl.hash);
      setRoute(nextRoute);
      window.scrollTo(0, 0);
    };

    window.addEventListener("popstate", onPopState);
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("message", onMessage);
    };
  }, []);

  const html = pages[route] ?? homeHtml;
  const srcDoc = useMemo(() => makeSrcDoc(html), [html]);

  return (
    <iframe
      key={route}
      title="Preserved Framer page"
      className="page-frame"
      srcDoc={srcDoc}
    />
  );
}

createRoot(document.getElementById("root")).render(<PreservedFramerPage />);
