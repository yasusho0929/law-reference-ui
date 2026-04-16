/**
 * kanji-number.js
 * Kanji number <-> Arabic number conversion utility
 */
var KanjiNumber = (function () {
  var KANJI_DIGITS = {
    "\u3007": 0,
    "\u4E00": 1,
    "\u4E8C": 2,
    "\u4E09": 3,
    "\u56DB": 4,
    "\u4E94": 5,
    "\u516D": 6,
    "\u4E03": 7,
    "\u516B": 8,
    "\u4E5D": 9
  };

  var DIGIT_TO_KANJI = [
    "\u3007", "\u4E00", "\u4E8C", "\u4E09", "\u56DB",
    "\u4E94", "\u516D", "\u4E03", "\u516B", "\u4E5D"
  ];

  var MULTIPLIERS = {
    "\u5341": 10,
    "\u767E": 100,
    "\u5343": 1000
  };

  function kanjiToNumber(str) {
    if (!str || str.length === 0) {
      return 0;
    }

    var result = 0;
    var current = 0;
    var i = 0;

    while (i < str.length) {
      var ch = str[i];

      if (KANJI_DIGITS[ch] !== undefined) {
        current = KANJI_DIGITS[ch];
        i++;
      } else if (MULTIPLIERS[ch] !== undefined) {
        var mult = MULTIPLIERS[ch];
        if (current === 0) {
          current = 1;
        }
        result += current * mult;
        current = 0;
        i++;
      } else {
        i++;
      }
    }

    result += current;
    return result;
  }

  function numberToKanji(num) {
    if (num === 0) return DIGIT_TO_KANJI[0];
    if (num < 0) return "";

    var result = "";

    var thousands = Math.floor(num / 1000);
    if (thousands > 0) {
      if (thousands > 1) result += DIGIT_TO_KANJI[thousands];
      result += "\u5343";
      num %= 1000;
    }

    var hundreds = Math.floor(num / 100);
    if (hundreds > 0) {
      if (hundreds > 1) result += DIGIT_TO_KANJI[hundreds];
      result += "\u767E";
      num %= 100;
    }

    var tens = Math.floor(num / 10);
    if (tens > 0) {
      if (tens > 1) result += DIGIT_TO_KANJI[tens];
      result += "\u5341";
      num %= 10;
    }

    if (num > 0) {
      result += DIGIT_TO_KANJI[num];
    }

    return result;
  }

  function parseArticleRef(text) {
    var match = text.match(
      /\u7B2C([\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u5341\u767E\u5343]+)\u6761(?:\u306E([\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u5341\u767E\u5343]+))?/
    );
    if (!match) return null;

    var articleNum = String(kanjiToNumber(match[1]));
    if (match[2]) {
      articleNum += "_" + kanjiToNumber(match[2]);
    }
    return articleNum;
  }

  function parseParagraphRef(text) {
    var match = text.match(
      /\u7B2C([\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u5341\u767E\u5343]+)\u9805/
    );
    if (!match) return null;
    return String(kanjiToNumber(match[1]));
  }

  function parseItemRef(text) {
    var match = text.match(
      /\u7B2C([\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u5341\u767E\u5343]+)\u53F7/
    );
    if (!match) return null;
    return String(kanjiToNumber(match[1]));
  }

  return {
    kanjiToNumber: kanjiToNumber,
    numberToKanji: numberToKanji,
    parseArticleRef: parseArticleRef,
    parseParagraphRef: parseParagraphRef,
    parseItemRef: parseItemRef
  };
})();
/**
 * xml-parser.js
 * Parse e-Gov law XML and convert to HTML for display.
 */
var XmlParser = (function () {
  function extractLawElement(xmlDoc) {
    var law = xmlDoc.querySelector("LawFullText > Law");
    if (law) return law;
    law = xmlDoc.querySelector("Law");
    if (law) return law;
    if (xmlDoc.documentElement && xmlDoc.documentElement.tagName === "Law") {
      return xmlDoc.documentElement;
    }
    return null;
  }

  function extractLawMeta(lawEl) {
    var meta = {
      era: lawEl.getAttribute("Era") || "",
      year: lawEl.getAttribute("Year") || "",
      num: lawEl.getAttribute("Num") || "",
      lawType: lawEl.getAttribute("LawType") || "",
      lawId: "",
      lawNum: "",
      lawTitle: ""
    };
    var root = lawEl.ownerDocument;
    var lawIdEl = root.querySelector("ApplData > LawId");
    if (lawIdEl) meta.lawId = lawIdEl.textContent.trim();
    var lawNumEl = lawEl.querySelector(":scope > LawNum");
    if (lawNumEl) meta.lawNum = lawNumEl.textContent.trim();
    var body = lawEl.querySelector(":scope > LawBody");
    if (body) {
      var titleEl = body.querySelector(":scope > LawTitle");
      if (titleEl) meta.lawTitle = titleEl.textContent.trim();
    }
    // Fallback: generate lawId from LawNum or Law element attributes when ApplData is missing
    if (!meta.lawId) {
      if (meta.lawNum) {
        meta.lawId = meta.lawNum;
      } else if (meta.era && meta.year && meta.num) {
        meta.lawId = meta.era + meta.year + "_" + meta.lawType + "_" + meta.num;
      }
    }
    return meta;
  }

  function lawTypeLabel(lawType) {
    var map = {
      Act: "\u6CD5\u5F8B",
      CabinetOrder: "\u653F\u4EE4",
      MinisterialOrdinance: "\u7701\u4EE4",
      Rule: "\u898F\u5247",
      Constitution: "\u61B2\u6CD5",
      ImperialOrder: "\u52C5\u4EE4"
    };
    return map[lawType] || lawType || "";
  }

  function directChildText(parent, tagName) {
    for (var i = 0; i < parent.children.length; i++) {
      if (parent.children[i].tagName === tagName) {
        return parent.children[i].textContent.trim();
      }
    }
    return "";
  }

  function directChildren(parent, tagName) {
    var result = [];
    for (var i = 0; i < parent.children.length; i++) {
      if (parent.children[i].tagName === tagName) {
        result.push(parent.children[i]);
      }
    }
    return result;
  }

  function parseSentences(container) {
    var sentences = directChildren(container, "Sentence");
    if (sentences.length === 0) {
      return escapeHtml(container.textContent.trim());
    }
    var html = "";
    for (var i = 0; i < sentences.length; i++) {
      var s = sentences[i];
      var fn = s.getAttribute("Function") || "main";
      var cls = fn === "proviso" ? "sentence proviso" : "sentence";
      html += '<span class="' + cls + '" data-function="' + escapeAttr(fn) + '">';
      html += escapeHtml(s.textContent);
      html += "</span>";
    }
    return html;
  }

  function parseSubitems(parent, level, articleNum) {
    var tagName = "Subitem" + level;
    var items = directChildren(parent, tagName);
    if (items.length === 0) return "";
    var html = "";
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      html += '<div class="subitem subitem-' + level + '">';
      var titleEl = item.querySelector(":scope > " + tagName + "Title");
      if (titleEl) {
        html += '<span class="subitem-title">' + escapeHtml(titleEl.textContent) + "</span>";
      }
      var sentenceEl = item.querySelector(":scope > " + tagName + "Sentence");
      if (sentenceEl) {
        html += '<span class="subitem-sentence">' + parseSentences(sentenceEl) + "</span>";
      }
      if (level < 3) {
        html += parseSubitems(item, level + 1, articleNum);
      }
      html += "</div>";
    }
    return html;
  }

  function parseItems(parent, articleNum) {
    var items = directChildren(parent, "Item");
    if (items.length === 0) return "";
    var html = "";
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var num = item.getAttribute("Num") || "";
      var id = "article-" + articleNum + "-item-" + num;
      html += '<div class="item" id="' + escapeAttr(id) + '">';
      var titleText = directChildText(item, "ItemTitle");
      if (titleText) {
        html += '<span class="item-title">' + escapeHtml(titleText) + "</span>";
      }
      var sentenceEl = item.querySelector(":scope > ItemSentence");
      if (sentenceEl) {
        html += '<span class="item-sentence">' + parseSentences(sentenceEl) + "</span>";
      }
      html += parseSubitems(item, 1, articleNum);
      html += "</div>";
    }
    return html;
  }

  function parseParagraphs(parent, articleNum) {
    var paragraphs = directChildren(parent, "Paragraph");
    if (paragraphs.length === 0) return "";
    var html = "";
    for (var i = 0; i < paragraphs.length; i++) {
      var para = paragraphs[i];
      var num = para.getAttribute("Num") || String(i + 1);
      var id = "article-" + articleNum + "-paragraph-" + num;
      html += '<div class="paragraph" id="' + escapeAttr(id) + '" data-article="' + escapeAttr(articleNum) + '" data-paragraph="' + escapeAttr(num) + '">';
      var paraNumText = directChildText(para, "ParagraphNum");
      if (paraNumText) {
        html += '<span class="paragraph-num">' + escapeHtml(paraNumText) + "</span>";
      }
      var sentenceEl = para.querySelector(":scope > ParagraphSentence");
      if (sentenceEl) {
        html += '<span class="paragraph-sentence">' + parseSentences(sentenceEl) + "</span>";
      }
      html += parseItems(para, articleNum);
      html += "</div>";
    }
    return html;
  }

  function parseArticle(articleEl) {
    var num = articleEl.getAttribute("Num") || "";
    var html = '<article class="article" id="article-' + escapeAttr(num) + '" data-article-num="' + escapeAttr(num) + '">';
    var caption = directChildText(articleEl, "ArticleCaption");
    if (caption) {
      html += '<span class="article-caption">' + escapeHtml(caption) + "</span>";
    }
    var title = directChildText(articleEl, "ArticleTitle");
    if (title) {
      html += '<span class="article-title">' + escapeHtml(title) + "</span>";
    }
    html += parseParagraphs(articleEl, num);
    html += "</article>";
    return html;
  }

  function parseStructure(parentEl) {
    var html = "";
    for (var i = 0; i < parentEl.children.length; i++) {
      var child = parentEl.children[i];
      var tag = child.tagName;
      switch (tag) {
        case "Part": html += parsePart(child); break;
        case "Chapter": html += parseChapter(child); break;
        case "Section": html += parseSection(child); break;
        case "Subsection": html += parseSubsection(child); break;
        case "Division": html += parseDivision(child); break;
        case "Article": html += parseArticle(child); break;
        default: break;
      }
    }
    return html;
  }

  function parsePart(el) {
    var num = el.getAttribute("Num") || "";
    var html = '<section class="part" id="part-' + escapeAttr(num) + '">';
    var title = directChildText(el, "PartTitle");
    if (title) html += '<h2 class="part-title">' + escapeHtml(title) + "</h2>";
    html += parseStructure(el);
    html += "</section>";
    return html;
  }

  function parseChapter(el) {
    var num = el.getAttribute("Num") || "";
    var html = '<section class="chapter" id="chapter-' + escapeAttr(num) + '">';
    var title = directChildText(el, "ChapterTitle");
    if (title) html += '<h2 class="chapter-title">' + escapeHtml(title) + "</h2>";
    html += parseStructure(el);
    html += "</section>";
    return html;
  }

  function parseSection(el) {
    var num = el.getAttribute("Num") || "";
    var html = '<section class="section" id="section-' + escapeAttr(num) + '">';
    var title = directChildText(el, "SectionTitle");
    if (title) html += '<h3 class="section-title">' + escapeHtml(title) + "</h3>";
    html += parseStructure(el);
    html += "</section>";
    return html;
  }

  function parseSubsection(el) {
    var num = el.getAttribute("Num") || "";
    var html = '<section class="subsection" id="subsection-' + escapeAttr(num) + '">';
    var title = directChildText(el, "SubsectionTitle");
    if (title) html += '<h4 class="subsection-title">' + escapeHtml(title) + "</h4>";
    html += parseStructure(el);
    html += "</section>";
    return html;
  }

  function parseDivision(el) {
    var num = el.getAttribute("Num") || "";
    var html = '<section class="division" id="division-' + escapeAttr(num) + '">';
    var title = directChildText(el, "DivisionTitle");
    if (title) html += '<h4 class="division-title">' + escapeHtml(title) + "</h4>";
    html += parseStructure(el);
    html += "</section>";
    return html;
  }

  function parseTOC(tocEl) {
    if (!tocEl) return "";
    var html = '<nav class="toc"><details><summary>目次</summary>';
    html += '<div class="toc-content">' + escapeHtml(tocEl.textContent) + "</div>";
    html += "</details></nav>";
    return html;
  }

  function parseSupplProvision(el) {
    if (!el) return "";
    var label = el.getAttribute("AmendLawNum") || "";
    var html = '<section class="suppl-provision">';
    var title = directChildText(el, "SupplProvisionLabel");
    if (title) {
      html += '<h2 class="suppl-provision-title">' + escapeHtml(title);
      if (label) html += '<span class="amend-law-num">(' + escapeHtml(label) + ")</span>";
      html += "</h2>";
    }
    html += parseStructure(el);
    var paragraphs = directChildren(el, "Paragraph");
    if (paragraphs.length > 0) {
      html += parseParagraphs(el, "suppl");
    }
    html += "</section>";
    return html;
  }

  function parseAppdxTable(el) {
    if (!el) return "";
    var title = directChildText(el, "AppdxTableTitle");
    var idAttr = title ? ' id="appdx-' + escapeAttr(title.replace(/\s+/g, "")) + '"' : "";
    var html = '<section class="appdx-table"' + idAttr + '>';
    if (title) html += '<h2 class="appdx-table-title">' + escapeHtml(title) + "</h2>";
    var relArt = directChildText(el, "RelatedArticleNum");
    if (relArt) html += '<div class="related-article-num">' + escapeHtml(relArt) + "</div>";
    var tableStructs = el.querySelectorAll("TableStruct");
    for (var i = 0; i < tableStructs.length; i++) {
      html += parseTableStruct(tableStructs[i]);
    }
    html += "</section>";
    return html;
  }

  function parseTableStruct(el) {
    var html = '<div class="table-struct">';
    var tables = el.querySelectorAll("Table");
    for (var i = 0; i < tables.length; i++) {
      html += parseTable(tables[i]);
    }
    html += "</div>";
    return html;
  }

  function parseTable(tableEl) {
    var html = '<table class="law-table">';
    var rows = tableEl.querySelectorAll("TableRow");
    for (var r = 0; r < rows.length; r++) {
      html += "<tr>";
      var columns = rows[r].querySelectorAll("TableColumn");
      for (var c = 0; c < columns.length; c++) {
        var col = columns[c];
        var colspan = col.getAttribute("colspan") || "";
        var rowspan = col.getAttribute("rowspan") || "";
        html += "<td";
        if (colspan) html += ' colspan="' + escapeAttr(colspan) + '"';
        if (rowspan) html += ' rowspan="' + escapeAttr(rowspan) + '"';
        html += ">";
        var sentences = col.querySelectorAll("Sentence");
        if (sentences.length > 0) {
          for (var s = 0; s < sentences.length; s++) {
            html += escapeHtml(sentences[s].textContent);
          }
        } else {
          html += escapeHtml(col.textContent.trim());
        }
        html += "</td>";
      }
      html += "</tr>";
    }
    html += "</table>";
    return html;
  }

  function parseLaw(xmlDoc) {
    var lawEl = extractLawElement(xmlDoc);
    if (!lawEl) {
      return '<div class="parse-error">Law element not found in XML.</div>';
    }
    var meta = extractLawMeta(lawEl);
    var body = lawEl.querySelector(":scope > LawBody");
    if (!body) {
      return '<div class="parse-error">LawBody element not found.</div>';
    }
    var html = '<article class="law" data-law-id="' + escapeAttr(meta.lawId) + '" data-law-type="' + escapeAttr(meta.lawType) + '">';
    if (meta.lawNum) {
      html += '<div class="law-num">' + escapeHtml(meta.lawNum) + "</div>";
    }
    if (meta.lawTitle) {
      var typeLabel = lawTypeLabel(meta.lawType);
      html += '<h1 class="law-title">';
      if (typeLabel) html += '<span class="law-type-badge">' + escapeHtml(typeLabel) + "</span> ";
      html += escapeHtml(meta.lawTitle) + "</h1>";
    }
    var enact = body.querySelector(":scope > EnactStatement");
    if (enact) {
      html += '<div class="enact-statement">' + escapeHtml(enact.textContent.trim()) + "</div>";
    }
    var toc = body.querySelector(":scope > TOC");
    html += parseTOC(toc);
    var mainProv = body.querySelector(":scope > MainProvision");
    if (mainProv) {
      html += '<div class="main-provision">';
      html += parseStructure(mainProv);
      var directParas = directChildren(mainProv, "Paragraph");
      if (directParas.length > 0) {
        html += parseParagraphs(mainProv, "main");
      }
      html += "</div>";
    }
    var supplProvisions = directChildren(body, "SupplProvision");
    for (var sp = 0; sp < supplProvisions.length; sp++) {
      html += parseSupplProvision(supplProvisions[sp]);
    }
    var appdxTables = directChildren(body, "AppdxTable");
    for (var at = 0; at < appdxTables.length; at++) {
      html += parseAppdxTable(appdxTables[at]);
    }
    html += "</article>";
    return html;
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function escapeAttr(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  return {
    parseLaw: parseLaw,
    extractLawElement: extractLawElement,
    extractLawMeta: extractLawMeta,
    lawTypeLabel: lawTypeLabel
  };
})();
/**
 * reference-linker.js
 * Detect cross-reference expressions in law text and convert to clickable links.
 */
var ReferenceLinker = (function () {
  var K = "\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u5341\u767E\u5343";
  var KANA = "\u30A2\u30A4\u30A6\u30A8\u30AA\u30AB\u30AD\u30AF\u30B1\u30B3\u30B5\u30B7\u30B9\u30BB\u30BD\u30BF\u30C1\u30C4\u30C6\u30C8\u30CA\u30CB\u30CC\u30CD\u30CE\u30CF\u30D2\u30D5\u30D8\u30DB\u30DE\u30DF\u30E0\u30E1\u30E2\u30E4\u30E6\u30E8\u30E9\u30EA\u30EB\u30EC\u30ED\u30EF\u30F0\u30F1\u30F2\u30F3";

  var COMPOUND_RE = new RegExp(
    "\u7B2C[" + K + "]+\u6761(?:\u306E[" + K + "]+)?(?:\u7B2C[" + K + "]+\u9805)?(?:\u7B2C[" + K + "]+\u53F7(?:[" + KANA + "]|\u306E[" + K + KANA + "]+)?)?",
    "g"
  );

  var RELATIVE_RE = /(\u524D\u6761|\u6B21\u6761|\u540C\u6761|\u524D\u9805|\u540C\u9805|\u6B21\u9805|\u524D\u53F7|\u540C\u53F7|\u6B21\u53F7)/g;

  var FORMAL_CITATION_RE = new RegExp(
    "([^\\s\uFF08\u300C\u3001\u3002]{2,30}?)\uFF08(" +
    "(?:\u660E\u6CBB|\u5927\u6B63|\u662D\u548C|\u5E73\u6210|\u4EE4\u548C)" +
    "[" + K + "]+\u5E74" +
    "(?:\u6CD5\u5F8B|\u653F\u4EE4|\u7701\u4EE4|\u5E9C\u4EE4)" +
    "\u7B2C[" + K + "]+\u53F7)" +
    "\uFF09",
    "g"
  );

  function parseCompoundRef(text) {
    var result = { article: "", paragraph: "", item: "", itemSuffix: "" };
    var artNum = KanjiNumber.parseArticleRef(text);
    if (artNum) result.article = artNum;
    var paraNum = KanjiNumber.parseParagraphRef(text);
    if (paraNum) result.paragraph = paraNum;
    var itemNum = KanjiNumber.parseItemRef(text);
    if (itemNum) result.item = itemNum;
    var suffixMatch = text.match(/\u7B2C[\u4E00-\u9FFF]+\u53F7\u306E([^\s\u3001\u3002\uFF09\u300D]+)/);
    if (suffixMatch) result.itemSuffix = suffixMatch[1];
    return result;
  }

  function resolveRelative(text, context) {
    if (!context) return null;
    var currentArt = parseInt(context.article, 10) || 0;
    var currentPara = parseInt(context.paragraph, 10) || 0;

    switch (text) {
      case "\u524D\u6761":
        return currentArt > 1 ? { article: String(currentArt - 1), paragraph: "", item: "" } : null;
      case "\u6B21\u6761":
        return { article: String(currentArt + 1), paragraph: "", item: "" };
      case "\u540C\u6761":
        return currentArt ? { article: String(currentArt), paragraph: "", item: "" } : null;
      case "\u524D\u9805":
        return currentPara > 1 ? { article: context.article, paragraph: String(currentPara - 1), item: "" } : null;
      case "\u540C\u9805":
        return currentPara ? { article: context.article, paragraph: String(currentPara), item: "" } : null;
      case "\u6B21\u9805":
        return { article: context.article, paragraph: String(currentPara + 1), item: "" };
      default:
        return null;
    }
  }

  function linkify(text, context) {
    if (!text) return "";
    var matches = [];
    var m;

    FORMAL_CITATION_RE.lastIndex = 0;
    while ((m = FORMAL_CITATION_RE.exec(text)) !== null) {
      matches.push({
        start: m.index, end: m.index + m[0].length,
        type: "external", text: m[0], lawName: m[1], lawNum: m[2]
      });
    }

    COMPOUND_RE.lastIndex = 0;
    while ((m = COMPOUND_RE.exec(text)) !== null) {
      if (isOverlapping(matches, m.index, m.index + m[0].length)) continue;
      var ref = parseCompoundRef(m[0]);
      matches.push({
        start: m.index, end: m.index + m[0].length,
        type: "internal", text: m[0],
        article: ref.article, paragraph: ref.paragraph, item: ref.item, itemSuffix: ref.itemSuffix
      });
    }

    RELATIVE_RE.lastIndex = 0;
    while ((m = RELATIVE_RE.exec(text)) !== null) {
      if (isOverlapping(matches, m.index, m.index + m[0].length)) continue;
      var resolved = resolveRelative(m[0], context);
      if (resolved) {
        matches.push({
          start: m.index, end: m.index + m[0].length,
          type: "internal", text: m[0],
          article: resolved.article, paragraph: resolved.paragraph, item: resolved.item
        });
      }
    }

    matches.sort(function (a, b) { return a.start - b.start; });

    var result = "";
    var pos = 0;
    for (var i = 0; i < matches.length; i++) {
      var match = matches[i];
      if (match.start > pos) {
        result += text.substring(pos, match.start);
      }
      if (match.type === "external") {
        result += '<a class="ref-link" data-ref-type="external"';
        result += ' data-law-name="' + escapeAttr(match.lawName) + '"';
        result += ' data-law-num="' + escapeAttr(match.lawNum) + '"';
        result += ' href="#">' + escapeHtml(match.text) + "</a>";
      } else {
        result += '<a class="ref-link" data-ref-type="internal"';
        result += ' data-article="' + escapeAttr(match.article) + '"';
        if (match.paragraph) result += ' data-paragraph="' + escapeAttr(match.paragraph) + '"';
        if (match.item) result += ' data-item="' + escapeAttr(match.item) + '"';
        if (match.itemSuffix) result += ' data-item-suffix="' + escapeAttr(match.itemSuffix) + '"';
        result += ' href="#">' + escapeHtml(match.text) + "</a>";
      }
      pos = match.end;
    }
    if (pos < text.length) {
      result += text.substring(pos);
    }
    return result;
  }

  function isOverlapping(matches, start, end) {
    for (var i = 0; i < matches.length; i++) {
      if (start < matches[i].end && end > matches[i].start) return true;
    }
    return false;
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function escapeAttr(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  return {
    linkify: linkify,
    parseCompoundRef: parseCompoundRef,
    resolveRelative: resolveRelative
  };
})();
/**
 * bracket-decorator.js
 * Colorize and make collapsible nested brackets.
 */
var BracketDecorator = (function () {
  var MAX_DEPTH = 4;
  var OPEN_PARENS = ["(", "\uFF08"];
  var CLOSE_PARENS = [")", "\uFF09"];
  var OPEN_QUOTE = "\u300C";
  var CLOSE_QUOTE = "\u300D";

  function isOpenParen(ch) { return OPEN_PARENS.indexOf(ch) !== -1; }
  function isCloseParen(ch) { return CLOSE_PARENS.indexOf(ch) !== -1; }

  function decorate(text) {
    return decorateTokens([{ type: "text", value: text || "" }]);
  }

  function decorateTokens(tokens) {
    if (!tokens || tokens.length === 0) return "";
    var normalized = normalizeTokens(tokens);
    if (normalized.length === 1 && normalized[0].type === "text" && !normalized[0].value) return "";
    var result = "";
    var stack = [];

    for (var t = 0; t < normalized.length; t++) {
      var token = normalized[t];
      if (token.type === "html") {
        result += token.value;
        continue;
      }
      var segment = token.value || "";
      for (var i = 0; i < segment.length; i++) {
        var ch = segment[i];
        if (isOpenParen(ch)) {
          var depthClass = "bracket-level-" + Math.min(stack.length, MAX_DEPTH - 1);
          result += '<span class="collapsible bracket-paren ' + depthClass + '" data-collapsed="false">';
          result += '<span class="bracket-open">' + escapeHtml(ch) + "</span>";
          result += '<span class="bracket-content">';
          stack.push("paren");
        } else if (isCloseParen(ch)) {
          result += closeBracket(ch, stack, "paren");
        } else if (ch === OPEN_QUOTE) {
          var qDepthClass = "bracket-level-" + Math.min(stack.length, MAX_DEPTH - 1);
          result += '<span class="collapsible bracket-quote ' + qDepthClass + '" data-collapsed="false">';
          result += '<span class="bracket-open">' + escapeHtml(ch) + "</span>";
          result += '<span class="bracket-content">';
          stack.push("quote");
        } else if (ch === CLOSE_QUOTE) {
          result += closeBracket(ch, stack, "quote");
        } else {
          result += escapeHtml(ch);
        }
      }
    }
    while (stack.length > 0) {
      stack.pop();
      result += "</span></span>";
    }
    return result;
  }

  function closeBracket(ch, stack, expectedType) {
    if (stack.length === 0) return escapeHtml(ch);
    var top = stack[stack.length - 1];
    if (top !== expectedType) return escapeHtml(ch);
    stack.pop();
    return "</span>" + '<span class="bracket-close">' + escapeHtml(ch) + "</span></span>";
  }

  function normalizeTokens(tokens) {
    var result = [];
    for (var i = 0; i < tokens.length; i++) {
      if (!tokens[i]) continue;
      if (tokens[i].type === "html") result.push({ type: "html", value: tokens[i].value || "" });
      else result.push({ type: "text", value: tokens[i].value || "" });
    }
    return result;
  }

  var _globalHandlerAttached = false;

  function attachCollapseHandlers() {
    if (_globalHandlerAttached) return;
    var container = document.querySelector(".pane-container");
    if (!container) return;
    _globalHandlerAttached = true;
    container.addEventListener("click", function (e) {
      if (e.target.closest(".ref-link") || e.target.closest(".custom-deco-link")) return;
      var collapsible = e.target.closest(".collapsible");
      if (!collapsible) return;
      var collapsed = collapsible.getAttribute("data-collapsed") === "true";
      collapsible.setAttribute("data-collapsed", collapsed ? "false" : "true");
      e.stopPropagation();
    });
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  return {
    decorate: decorate,
    decorateTokens: decorateTokens,
    attachCollapseHandlers: attachCollapseHandlers
  };
})();
/**
 * decoration-store.js
 * Manage decoration data in localStorage and JSON files.
 * Supports both legacy per-law storage and new group-based storage.
 */
var DecorationStore = (function () {
  var STORAGE_PREFIX = "law-ref-ui-deco-";
  var GROUP_PREFIX = "law-ref-ui-group-deco-";
  // In-memory store (authoritative; localStorage is best-effort backup to avoid QuotaExceededError)
  var memGroupStore = {};
  var memLawStore = {};

  // --- Legacy per-law (v1 compat) ---

  function load(lawId) {
    if (!lawId) return null;
    if (memLawStore[lawId]) return memLawStore[lawId];
    try {
      var json = localStorage.getItem(STORAGE_PREFIX + lawId);
      if (!json) return null;
      var data = JSON.parse(json);
      memLawStore[lawId] = data;
      return data;
    } catch (e) { return null; }
  }

  function save(lawId, data) {
    if (!lawId) return;
    data.updatedAt = new Date().toISOString();
    memLawStore[lawId] = data;
    try { localStorage.setItem(STORAGE_PREFIX + lawId, JSON.stringify(data)); } catch (e) { /* quota exceeded - memory store is authoritative */ }
  }

  function createEmpty(lawId, lawName) {
    return {
      lawId: lawId || "", lawName: lawName || "", version: "1.0",
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      decorations: {}
    };
  }

  function getOrCreate(lawId, lawName) {
    var data = load(lawId);
    if (!data) { data = createEmpty(lawId, lawName); save(lawId, data); }
    return data;
  }

  function listStoredLawIds() {
    var ids = [];
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (key.indexOf(STORAGE_PREFIX) === 0 && key.indexOf(GROUP_PREFIX) !== 0) {
        ids.push(key.substring(STORAGE_PREFIX.length));
      }
    }
    return ids;
  }

  // --- Group-based storage (v2) ---

  function loadGroup(groupId) {
    if (!groupId) return null;
    // Memory-first (authoritative)
    if (memGroupStore[groupId]) return memGroupStore[groupId];
    // Fall back to localStorage (best-effort)
    try {
      var json = localStorage.getItem(GROUP_PREFIX + groupId);
      if (!json) return null;
      var data = JSON.parse(json);
      memGroupStore[groupId] = data;
      return data;
    } catch (e) { return null; }
  }

  function saveGroup(groupId, data) {
    if (!groupId) return;
    data.updatedAt = new Date().toISOString();
    // Always save to in-memory store (authoritative)
    memGroupStore[groupId] = data;
    // Best-effort localStorage backup (may fail due to quota, but memory is kept)
    try {
      localStorage.setItem(GROUP_PREFIX + groupId, JSON.stringify(data));
    } catch (e) {
      // Quota exceeded - data is safe in memGroupStore; user can export via Save Group
    }
  }

  function createGroupEmpty(groupId, groupName) {
    return {
      groupId: groupId || "",
      groupName: groupName || "",
      version: "2.0",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      decorations: {},
      autoLinks: { generatedAt: null, links: [] }
    };
  }

  function getOrCreateGroup(groupId, groupName) {
    var data = loadGroup(groupId);
    if (!data) { data = createGroupEmpty(groupId, groupName); saveGroup(groupId, data); }
    return data;
  }

  function exportGroupJSON(groupId, groupName) {
    var data = loadGroup(groupId);
    if (!data) { data = createGroupEmpty(groupId, groupName); }
    var json = JSON.stringify(data, null, 2);
    var blob = new Blob([json], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = (groupName || groupId || "decorations") + "-decorations.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function importGroupJSON(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          var data = JSON.parse(e.target.result);
          if (!data.groupId) { reject(new Error("Invalid: missing groupId.")); return; }
          saveGroup(data.groupId, data);
          resolve(data);
        } catch (err) { reject(err); }
      };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsText(file);
    });
  }

  // --- Legacy compat aliases ---

  function exportJSON(lawId) {
    var data = load(lawId);
    if (!data) return;
    var json = JSON.stringify(data, null, 2);
    var blob = new Blob([json], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = (lawId || "decorations") + ".json"; a.click();
    URL.revokeObjectURL(url);
  }

  function importJSON(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function (e) {
        try {
          var data = JSON.parse(e.target.result);
          if (!data.lawId) { reject(new Error("Invalid: missing lawId.")); return; }
          save(data.lawId, data);
          resolve(data);
        } catch (err) { reject(err); }
      };
      reader.onerror = function () { reject(reader.error); };
      reader.readAsText(file);
    });
  }

  function applyDecorations(container, lawId) {
    var data = load(lawId);
    if (!data || !data.decorations) return { applied: 0, warnings: [] };
    var applied = 0;
    var warnings = [];
    var keys = Object.keys(data.decorations);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var target = container.querySelector("#" + CSS.escape(key));
      if (!target) { warnings.push(key + " not found."); continue; }
      var deco = data.decorations[key];
      if (deco.annotations) {
        for (var a = 0; a < deco.annotations.length; a++) { applied++; }
      }
    }
    return { applied: applied, warnings: warnings };
  }

  return {
    load: load, save: save, createEmpty: createEmpty, getOrCreate: getOrCreate,
    exportJSON: exportJSON, importJSON: importJSON, applyDecorations: applyDecorations,
    listStoredLawIds: listStoredLawIds,
    loadGroup: loadGroup, saveGroup: saveGroup, createGroupEmpty: createGroupEmpty,
    getOrCreateGroup: getOrCreateGroup, exportGroupJSON: exportGroupJSON,
    importGroupJSON: importGroupJSON
  };
})();
/**
 * group-manager.js
 * Group CRUD operations and sidebar rendering.
 * A group contains: law (1), enforcementOrder (1), enforcementRegulation (1), notifications (N).
 */
var GroupManager = (function () {
  var STORAGE_KEY = "law-ref-ui-groups";
  var groups = [];
  var selectedGroupId = null;
  var onGroupSelect = null;
  var onMemberClick = null;

  function init(callbacks) {
    if (callbacks) {
      onGroupSelect = callbacks.onGroupSelect || null;
      onMemberClick = callbacks.onMemberClick || null;
    }
    groups = [];
    selectedGroupId = null;
    render();
  }

  // --- Storage ---

  function load() {
    try {
      var json = localStorage.getItem(STORAGE_KEY);
      groups = json ? JSON.parse(json) : [];
    } catch (e) { groups = []; }
  }

  function save() {
    // No-op: groups are managed in memory only.
    // Use "Save Group" button to export as JSON.
  }

  // --- CRUD ---

  function createGroup(name) {
    var group = {
      id: "group-" + Date.now(),
      name: name || "New Group",
      createdAt: new Date().toISOString(),
      xmlBasePath: "",
      law: null,
      enforcementOrder: null,
      enforcementRegulation: null,
      notifications: []
    };
    groups.push(group);
    save();
    render();
    selectGroup(group.id);
    return group;
  }

  function deleteGroup(groupId) {
    groups = groups.filter(function (g) { return g.id !== groupId; });
    if (selectedGroupId === groupId) selectedGroupId = null;
    save();
    render();
  }

  function renameGroup(groupId, newName) {
    var group = findGroup(groupId);
    if (group) { group.name = newName; save(); render(); }
  }

  function findGroup(groupId) {
    for (var i = 0; i < groups.length; i++) {
      if (groups[i].id === groupId) return groups[i];
    }
    return null;
  }

  function getSelectedGroup() {
    return selectedGroupId ? findGroup(selectedGroupId) : null;
  }

  function getGroups() { return groups; }

  function selectGroup(groupId) {
    if (selectedGroupId === groupId) return; // No-op if already selected (avoids redundant Manage Link refresh)
    selectedGroupId = groupId;
    render();
    if (onGroupSelect) onGroupSelect(findGroup(groupId));
  }

  // --- Slot management ---

  function slotForLawType(lawType) {
    switch (lawType) {
      case "Act": return "law";
      case "CabinetOrder": return "enforcementOrder";
      case "MinisterialOrdinance": case "Rule": return "enforcementRegulation";
      default: return "notification";
    }
  }

  function addToGroup(groupId, lawMeta) {
    var group = findGroup(groupId);
    if (!group) return false;
    var slot = slotForLawType(lawMeta.lawType);
    var entry = {
      lawId: lawMeta.lawId || "",
      lawName: lawMeta.lawTitle || lawMeta.lawName || "",
      lawType: lawMeta.lawType || "",
      filePath: lawMeta.filePath || ""
    };
    if (slot === "notification") {
      entry.id = "notif-" + Date.now();
      group.notifications.push(entry);
    } else {
      if (group[slot] && group[slot].lawId === entry.lawId) {
        // Preserve existing filePath if new one is empty
        if (!entry.filePath && group[slot].filePath) entry.filePath = group[slot].filePath;
        group[slot] = entry;
        save();
        return true;
      }
      group[slot] = entry;
    }
    save();
    render();
    return true;
  }

  function setSlot(groupId, slotKey, entry) {
    var group = findGroup(groupId);
    if (!group) return false;
    if (slotKey === "notification") {
      if (!entry.id) entry.id = "notif-" + Date.now();
      group.notifications.push(entry);
    } else {
      group[slotKey] = entry;
    }
    render();
    return true;
  }

  function removeFromGroup(groupId, slot, notifId) {
    var group = findGroup(groupId);
    if (!group) return;
    if (slot === "notifications" && notifId) {
      group.notifications = group.notifications.filter(function (n) { return n.id !== notifId; });
    } else {
      group[slot] = null;
    }
    save();
    render();
  }

  // --- Sidebar rendering ---

  function render() {
    var panel = document.getElementById("group-panel-content");
    if (!panel) return;
    panel.innerHTML = "";

    var group = selectedGroupId ? findGroup(selectedGroupId) : null;
    if (group) {
      panel.appendChild(renderGroupItem(group));
    } else {
      var empty = document.createElement("div");
      empty.className = "group-panel-empty";
      empty.textContent = "No group selected. Click \"New Group\" or \"Open Group\" to start.";
      panel.appendChild(empty);
    }
  }

  function renderGroupItem(group) {
    var el = document.createElement("div");
    el.className = "group-item";
    el.setAttribute("data-group-id", group.id);

    // Group name header
    var nameRow = document.createElement("div");
    nameRow.className = "group-name-row";

    var nameEl = document.createElement("span");
    nameEl.className = "group-name";
    nameEl.textContent = group.name;
    nameRow.appendChild(nameEl);
    el.appendChild(nameRow);

    // XML base path row
    var pathRow = document.createElement("div");
    pathRow.className = "group-xml-path-row";

    var pathLabel = document.createElement("span");
    pathLabel.className = "xml-path-label";
    pathLabel.textContent = "XML Path:（メモ用） ";
    pathRow.appendChild(pathLabel);

    var pathValue = document.createElement("span");
    pathValue.className = "xml-path-value";
    pathValue.textContent = group.xmlBasePath ? truncate(group.xmlBasePath, 30) : "(not set)";
    pathValue.title = group.xmlBasePath || "";
    pathRow.appendChild(pathValue);

    var pathEditBtn = document.createElement("button");
    pathEditBtn.className = "btn-small xml-path-edit-btn";
    pathEditBtn.textContent = "Edit";
    pathEditBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var newPath = prompt("Enter the absolute path to the XML folder:", group.xmlBasePath || "");
      if (newPath !== null) {
        newPath = newPath.trim();
        // Ensure trailing separator
        if (newPath && newPath.slice(-1) !== "\\" && newPath.slice(-1) !== "/") {
          newPath += "\\";
        }
        group.xmlBasePath = newPath;
        save();
        render();
      }
    });
    pathRow.appendChild(pathEditBtn);
    el.appendChild(pathRow);

    // Members
    var membersEl = document.createElement("div");
    membersEl.className = "group-members";

    membersEl.appendChild(renderSlot(group, "law", "Law", group.law));
    membersEl.appendChild(renderSlot(group, "enforcementOrder", "Order", group.enforcementOrder));
    membersEl.appendChild(renderSlot(group, "enforcementRegulation", "Reg", group.enforcementRegulation));
    membersEl.appendChild(renderNotifications(group));

    el.appendChild(membersEl);

    // Actions
    var actionsEl = document.createElement("div");
    actionsEl.className = "group-actions";

    // Open-group notice (shown right after "グループを開く" succeeds; hidden on any other button click)
    var openNotice = document.createElement("div");
    openNotice.className = "group-open-notice";
    openNotice.textContent = "「グループを開く」でjsonを開くと、↑に法令が表示されていると思いますが、もう一度、「参照」ボタンで各XMLデータを開く必要があります。";
    actionsEl.appendChild(openNotice);

    var renameBtn = document.createElement("button");
    renameBtn.className = "btn-small";
    renameBtn.textContent = "Rename";
    renameBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var newName = prompt("Group name:", group.name);
      if (newName && newName.trim()) renameGroup(group.id, newName.trim());
    });
    actionsEl.appendChild(renameBtn);

    var deleteBtn = document.createElement("button");
    deleteBtn.className = "btn-small btn-danger";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (confirm("Delete group '" + group.name + "'?")) deleteGroup(group.id);
    });
    actionsEl.appendChild(deleteBtn);

    el.appendChild(actionsEl);
    return el;
  }

  function renderSlot(group, slotKey, label, data) {
    var row = document.createElement("div");
    row.className = "member-slot" + (data ? "" : " empty");
    row.setAttribute("data-slot", slotKey);
    if (data) {
      row.setAttribute("data-group-id", group.id);
      row.setAttribute("data-law-id", data.lawId || "");
      row.setAttribute("data-law-name", data.lawName || "");
      row.setAttribute("data-law-type", data.lawType || "");
    }

    var badge = document.createElement("span");
    badge.className = "slot-badge slot-" + slotKey;
    badge.textContent = slotLabel(slotKey);
    row.appendChild(badge);

    var nameSpan = document.createElement("span");
    nameSpan.className = "slot-name";
    nameSpan.textContent = data ? truncate(data.lawName, 20) : "(empty)";
    if (data && data.filePath) {
      nameSpan.title = data.filePath;
    }
    row.appendChild(nameSpan);

    if (!data) {
      var emptyBrowseBtn = document.createElement("button");
      emptyBrowseBtn.className = "btn-small slot-browse-btn";
      emptyBrowseBtn.textContent = "\u53C2\u7167";
      emptyBrowseBtn.title = "Browse XML file for this slot";
      emptyBrowseBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        selectGroup(group.id);
        if (typeof App !== "undefined" && App.browseXmlForSlot) {
          App.browseXmlForSlot(group.id, slotKey);
        }
      });
      row.appendChild(emptyBrowseBtn);
    }

    if (data) {
      var handleOpen = function (e) {
        e.stopPropagation();
        selectGroup(group.id);
        if (onMemberClick) onMemberClick(group.id, slotKey, data);
      };

      row.style.cursor = "pointer";
      row.addEventListener("click", handleOpen);
      row.onclick = handleOpen;
      nameSpan.addEventListener("click", handleOpen);
      nameSpan.onclick = handleOpen;

      var browseBtn = document.createElement("button");
      browseBtn.className = "btn-small slot-browse-btn";
      browseBtn.textContent = "\u53C2\u7167";
      browseBtn.title = "Browse XML file for this slot";
      browseBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        selectGroup(group.id);
        if (typeof App !== "undefined" && App.browseXmlForSlot) {
          App.browseXmlForSlot(group.id, slotKey);
        }
      });
      row.appendChild(browseBtn);

      var showBtn = document.createElement("button");
      showBtn.className = "btn-small slot-show-btn";
      showBtn.textContent = "\u8868\u793A";
      showBtn.title = "Display in pane";
      showBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        selectGroup(group.id);
        if (typeof App !== "undefined" && App.openMemberInNextPane) {
          App.openMemberInNextPane(data);
        }
      });
      row.appendChild(showBtn);

      var removeBtn = document.createElement("button");
      removeBtn.className = "slot-remove";
      removeBtn.textContent = "x";
      removeBtn.title = "Remove from group";
      removeBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        removeFromGroup(group.id, slotKey);
      });
      row.appendChild(removeBtn);
    }

    return row;
  }

  function renderNotifications(group) {
    var container = document.createElement("div");
    container.className = "member-notifications";

    var header = document.createElement("div");
    header.className = "member-slot";
    var badge = document.createElement("span");
    badge.className = "slot-badge slot-notification";
    badge.textContent = "Notice";
    header.appendChild(badge);
    var count = document.createElement("span");
    count.className = "slot-name";
    count.textContent = group.notifications.length + " items";
    header.appendChild(count);

    var addBtn = document.createElement("button");
    addBtn.className = "btn-small notif-add-btn";
    addBtn.textContent = "+";
    addBtn.title = "Add notification XML";
    addBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      if (typeof App !== "undefined" && App.browseXmlForSlot) {
        App.browseXmlForSlot(group.id, "notification");
      }
    });
    header.appendChild(addBtn);
    container.appendChild(header);

    for (var i = 0; i < group.notifications.length; i++) {
      (function (notif) {
        var row = document.createElement("div");
        row.className = "notification-item";
        row.setAttribute("data-group-id", group.id);
        row.setAttribute("data-slot", "notification");
        row.setAttribute("data-law-id", notif.lawId || "");
        row.setAttribute("data-law-name", notif.lawName || notif.id || "");
        row.setAttribute("data-law-type", notif.lawType || "");

        var nameSpan = document.createElement("span");
        nameSpan.className = "slot-name";
        nameSpan.textContent = truncate(notif.lawName || notif.id, 18);
        if (notif.filePath) nameSpan.title = notif.filePath;
        row.appendChild(nameSpan);

        var showBtn = document.createElement("button");
        showBtn.className = "btn-small slot-show-btn";
        showBtn.textContent = "\u8868\u793A";
        showBtn.title = "Display in pane";
        showBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          if (typeof App !== "undefined" && App.openMemberInNextPane) {
            App.openMemberInNextPane(notif);
          }
        });
        row.appendChild(showBtn);

        var browseBtn = document.createElement("button");
        browseBtn.className = "btn-small slot-browse-btn";
        browseBtn.textContent = "\u53C2\u7167";
        browseBtn.title = "Browse XML file";
        browseBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          if (typeof App !== "undefined" && App.browseXmlForNotification) {
            App.browseXmlForNotification(group.id, notif.id);
          }
        });
        row.appendChild(browseBtn);

        var removeBtn = document.createElement("button");
        removeBtn.className = "slot-remove";
        removeBtn.textContent = "x";
        removeBtn.title = "Remove from group";
        removeBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          removeFromGroup(group.id, "notifications", notif.id);
        });
        row.appendChild(removeBtn);

        container.appendChild(row);
      })(group.notifications[i]);
    }

    return container;
  }

  function slotLabel(slot) {
    var labels = { law: "Law", enforcementOrder: "Order", enforcementRegulation: "Reg" };
    return labels[slot] || slot;
  }

  function truncate(str, max) {
    if (!str) return "";
    return str.length > max ? str.substring(0, max) + "..." : str;
  }

  function updateNotification(groupId, notifId, newEntry) {
    var group = findGroup(groupId);
    if (!group) return false;
    for (var i = 0; i < group.notifications.length; i++) {
      if (group.notifications[i].id === notifId) {
        newEntry.id = notifId;
        group.notifications[i] = newEntry;
        render();
        return true;
      }
    }
    return false;
  }

  return {
    init: init,
    createGroup: createGroup,
    deleteGroup: deleteGroup,
    renameGroup: renameGroup,
    findGroup: findGroup,
    getSelectedGroup: getSelectedGroup,
    getGroups: getGroups,
    selectGroup: selectGroup,
    addToGroup: addToGroup,
    setSlot: setSlot,
    removeFromGroup: removeFromGroup,
    updateNotification: updateNotification,
    slotForLawType: slotForLawType,
    render: render,
    load: load,
    save: save
  };
})();
/**
 * group-linker.js
 * Auto-detect cross-references within a group and convert to clickable links.
 *   施行令:   "法第X条..." -> 法律 (law)
 *   施行規則: "令第X条..." -> 施行令 (enforcementOrder)
 *   別表:     "令別表第X..." -> 施行令 (enforcementOrder), "別表第X..." -> same law (self)
 */
var GroupLinker = (function () {
  var K = "\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D\u5341\u767E\u5343";
  var KANA = "\u30A2\u30A4\u30A6\u30A8\u30AA\u30AB\u30AD\u30AF\u30B1\u30B3\u30B5\u30B7\u30B9\u30BB\u30BD\u30BF\u30C1\u30C4\u30C6\u30C8\u30CA\u30CB\u30CC\u30CD\u30CE\u30CF\u30D2\u30D5\u30D8\u30DB\u30DE\u30DF\u30E0\u30E1\u30E2\u30E4\u30E6\u30E8\u30E9\u30EA\u30EB\u30EC\u30ED\u30EF\u30F0\u30F1\u30F2\u30F3";
  var ARTICLE_SUFFIX = "(?:\u306E[" + K + "]+)?(?:\u7B2C[" + K + "]+\u9805)?(?:\u7B2C[" + K + "]+\u53F7(?:[" + KANA + "]|\u306E[" + K + KANA + "]+)?)?";

  var ARTICLE_REF = "\u7B2C[" + K + "]+\u6761" + ARTICLE_SUFFIX;

  // "令第X条..." -> enforcementOrder
  var ORDER_RE = new RegExp("(?:(?:\u65BD\u884C)?\u4EE4)\u7B2C([" + K + "]+)\u6761" + ARTICLE_SUFFIX, "g");

  // "施行令（...）第X条..." -> enforcementOrder (formal citation with parenthetical)
  var ORDER_CITATION_RE = new RegExp("(?:(?:\u65BD\u884C)?\u4EE4)\uFF08[^\uFF09]*\uFF09(" + ARTICLE_REF + ")", "g");

  // "規則第X条..." -> enforcementRegulation
  var REGULATION_RE = new RegExp("(?:(?:\u65BD\u884C)?\u898F\u5247)\u7B2C([" + K + "]+)\u6761" + ARTICLE_SUFFIX, "g");

  // "法第X条..." -> law
  var LAW_RE = new RegExp("(?:(?:\u6CD5\u5F8B)|\u6CD5)\u7B2C([" + K + "]+)\u6761" + ARTICLE_SUFFIX, "g");

  // "法律（...）第X条..." -> law (formal citation with parenthetical)
  var LAW_CITATION_RE = new RegExp("(?:\u6CD5\u5F8B|\u6CD5)\uFF08[^\uFF09]*\uFF09(" + ARTICLE_REF + ")", "g");

  // 別表 references: optional "令"/"施行令" prefix + "別表第X(のY)*"
  var APPDX_RE = new RegExp("((?:\u65BD\u884C)?\u4EE4)?(\u5225\u8868\u7B2C[" + K + "]+(?:\u306E[" + K + "]+)*)", "g");

  function createLinks() {
    var group = GroupManager.getSelectedGroup();
    if (!group) { App.showToast("Select a group first."); return; }

    var generated = [];
    var sentenceCount = 0;
    var missing = [];
    var processedLawIds = {};
    var scannedCount = 0;

    // Scan ALL registered slot members (not just displayed panes) from XML cache
    var slotKeys = ["law", "enforcementOrder", "enforcementRegulation"];
    var xmlCache = App.getXmlCache();
    for (var s = 0; s < slotKeys.length; s++) {
      var member = group[slotKeys[s]];
      if (!member || !member.lawId) continue;
      var xmlText = xmlCache[member.lawId];
      if (!xmlText) {
        missing.push(member.lawName || member.lawId);
        continue;
      }
      var before = generated.length;
      sentenceCount += scanMemberFromXml(xmlText, member, slotKeys[s], group, generated);
      for (var g = before; g < generated.length; g++) {
        generated[g].sourceLawName = member.lawName || "";
      }
      processedLawIds[member.lawId] = true;
      scannedCount++;
    }

    persistAutoLinks(group, generated);

    // Force full re-render of displayed panes so group/appdx links appear immediately
    var panes = App.getPanes();
    for (var i = 0; i < panes.length; i++) {
      if (!panes[i] || !panes[i].xmlDoc) continue;
      if (!processedLawIds[panes[i].lawId]) continue;
      if (!panes[i].slot && panes[i].lawType) {
        panes[i].slot = GroupManager.slotForLawType(panes[i].lawType);
      }
      // Full re-render via App.renderLaw rebuilds internal/external refs fresh
      App.renderLaw(i, panes[i].xmlDoc, {
        lawId: panes[i].lawId,
        lawTitle: panes[i].lawName,
        lawType: panes[i].lawType
      });
      // Then apply group/appdx refs on top
      var paneEl = document.getElementById("pane-" + i);
      if (!paneEl) continue;
      var contentEl = paneEl.querySelector(".pane-content");
      if (!contentEl) continue;
      processPane(contentEl, group, panes[i], []);
    }

    var msg = "Created " + generated.length + " group links in " + sentenceCount
      + " sentences across " + scannedCount + " law(s).";
    if (missing.length > 0) {
      msg += " (XML not loaded: " + missing.join(", ") + ")";
    }
    App.showToast(msg);
    // Auto-refresh the Manage Link pane
    if (typeof DecorationUI !== "undefined") DecorationUI.showManageView();
  }

  /** Scan a registered member's XML (no DOM required) and collect group link metadata */
  function scanMemberFromXml(xmlText, member, slotKey, group, generated) {
    var parser = new DOMParser();
    var xmlDoc = parser.parseFromString(xmlText, "application/xml");
    if (xmlDoc.querySelector("parsererror")) return 0;
    var html;
    try { html = XmlParser.parseLaw(xmlDoc); } catch (e) { return 0; }
    var tmpDiv = document.createElement("div");
    tmpDiv.innerHTML = html;

    var fakePaneState = {
      lawId: member.lawId, lawName: member.lawName,
      lawType: member.lawType, slot: slotKey
    };
    return processPane(tmpDiv, group, fakePaneState, generated);
  }

  /** Get all auto links from storage (storage is the single source of truth) */
  function getAllAutoLinks(group) {
    if (!group) return [];
    var storage = DecorationStore.loadGroup(group.id);
    return (storage && storage.autoLinks && storage.autoLinks.links) || [];
  }

  function processPane(container, group, paneState, generated, options) {
    // Select outer wrappers; inner .sentence spans are scanned via their parent's textContent
    // (avoids double-scanning .paragraph-sentence > .sentence nesting)
    var targets = container.querySelectorAll(".article-caption, .paragraph-sentence, .item-sentence, .subitem-sentence");
    var count = 0;
    options = options || {};

    // When filtering by storage, only keep auto links that are still registered in autoLinks.
    // This honors edits/deletes (which remove entries from storage) across re-renders.
    var allowedKeys = null;
    if (options.filterByStorage) {
      var storage = DecorationStore.loadGroup(group.id);
      // Only filter once Create Links has been run at least once (generatedAt is set).
      // Before first run, storage has no entries and filtering would suppress all auto links on initial render.
      if (storage && storage.autoLinks && storage.autoLinks.generatedAt) {
        var stored = storage.autoLinks.links || [];
        allowedKeys = {};
        for (var s = 0; s < stored.length; s++) {
          var k = autoLinkKey(stored[s]);
          allowedKeys[k] = true;
        }
      }
    }

    for (var i = 0; i < targets.length; i++) {
      var el = targets[i];
      var plainText = el.getAttribute("data-raw-text") || el.textContent || "";
      if (!plainText.trim()) continue;
      var html = el.innerHTML;
      var context = App.getRefContext(el);
      var result = linkifyGroupRefs(plainText, group, paneState, context, { allowedKeys: allowedKeys });
      var linkedHtml = App.applyReferenceLinksPreservingAnchors(result.html, context);
      var newHtml = App.applyBracketsToLinkedHtml(linkedHtml);
      if (newHtml !== html) {
        el.innerHTML = newHtml;
        if (generated && result.generated.length > 0) {
          Array.prototype.push.apply(generated, result.generated);
        }
        count++;
      }
    }
    return count;
  }

  function autoLinkKey(g) {
    return (g.sourceLawId || "") + "|" + (g.sourceArticle || "") + "|" + (g.sourceParagraph || "") + "|" + (g.text || "");
  }

  function linkifyGroupRefs(html, group, paneState, context, options) {
    var text = html || "";
    var replacements = [];
    var generated = [];
    options = options || {};
    var allowedKeys = options.allowedKeys || null;

    var slot = paneState ? paneState.slot || GroupManager.slotForLawType(paneState.lawType) : "";

    // 施行令: "法第X条..." or "法律（...）第X条..." -> 法律
    if (slot === "enforcementOrder") {
      scanPattern(text, LAW_RE, "law", group, replacements, generated, paneState, context);
      scanCitationPattern(text, LAW_CITATION_RE, "law", group, replacements, generated, paneState, context);
    }
    // 施行規則: "令第X条..." or "施行令（...）第X条..." -> 施行令, then "法第X条..." -> 法律
    if (slot === "enforcementRegulation") {
      scanPattern(text, ORDER_RE, "enforcementOrder", group, replacements, generated, paneState, context);
      scanCitationPattern(text, ORDER_CITATION_RE, "enforcementOrder", group, replacements, generated, paneState, context);
      scanPattern(text, LAW_RE, "law", group, replacements, generated, paneState, context);
      scanCitationPattern(text, LAW_CITATION_RE, "law", group, replacements, generated, paneState, context);
    }

    // 別表 references: "令別表第X..." -> enforcementOrder, "別表第X..." -> self (same law)
    scanAppdxPattern(text, APPDX_RE, group, replacements, generated, paneState, context);

    // When storage-filtering, drop entries not in autoLinks (e.g. deleted or edited-to-custom)
    if (allowedKeys) {
      var filteredReps = [];
      var filteredGen = [];
      for (var fi = 0; fi < generated.length; fi++) {
        if (allowedKeys[autoLinkKey(generated[fi])]) {
          filteredReps.push(replacements[fi]);
          filteredGen.push(generated[fi]);
        }
      }
      replacements = filteredReps;
      generated = filteredGen;
    }

    if (replacements.length === 0) return { html: text, generated: [] };

    // Sort by position descending to replace from end
    replacements.sort(function (a, b) { return b.start - a.start; });

    var result = text;
    for (var i = 0; i < replacements.length; i++) {
      var r = replacements[i];
      result = result.substring(0, r.start) + r.replacement + result.substring(r.end);
    }
    return { html: result, generated: generated };
  }

  function scanPattern(text, regex, slot, group, replacements, generated, paneState, context) {
    regex.lastIndex = 0;
    var m;
    while ((m = regex.exec(text)) !== null) {
      var start = m.index;
      var end = start + m[0].length;
      // Skip if already in replacements
      if (isOverlappingReplacements(replacements, start, end)) continue;

      var member = group[slot];
      if (!member) continue;

      var ref = parseGroupRef(m[0]);

      var link = '<a class="ref-link" data-ref-type="group"';
      link += ' data-target-slot="' + slot + '"';
      link += ' data-article="' + escapeAttr(ref.article) + '"';
      if (ref.paragraph) link += ' data-paragraph="' + escapeAttr(ref.paragraph) + '"';
      if (ref.item) link += ' data-item="' + escapeAttr(ref.item) + '"';
      link += ' href="#">' + escapeHtml(m[0]) + '</a>';

      replacements.push({ start: start, end: end, replacement: link });
      generated.push({
        sourceLawId: paneState ? paneState.lawId : "",
        sourceArticle: context ? context.article : "",
        sourceParagraph: context ? context.paragraph : "",
        text: m[0],
        targetLawId: member.lawId,
        targetSlot: slot,
        targetArticle: ref.article,
        targetParagraph: ref.paragraph || ""
      });
    }
  }

  /** Scan for formal citation patterns like "施行令（...）第X条..." and link just the article ref part */
  function scanCitationPattern(text, regex, slot, group, replacements, generated, paneState, context) {
    regex.lastIndex = 0;
    var m;
    while ((m = regex.exec(text)) !== null) {
      if (!m[1]) continue;
      // The link covers only the article ref part (captured group 1), not the full citation
      var refText = m[1];
      var end = m.index + m[0].length;
      var start = end - refText.length;
      if (isOverlappingReplacements(replacements, start, end)) continue;

      var member = group[slot];
      if (!member) continue;

      var ref = parseGroupRef(refText);

      var link = '<a class="ref-link" data-ref-type="group"';
      link += ' data-target-slot="' + slot + '"';
      link += ' data-article="' + escapeAttr(ref.article) + '"';
      if (ref.paragraph) link += ' data-paragraph="' + escapeAttr(ref.paragraph) + '"';
      if (ref.item) link += ' data-item="' + escapeAttr(ref.item) + '"';
      link += ' href="#">' + escapeHtml(refText) + '</a>';

      replacements.push({ start: start, end: end, replacement: link });
      generated.push({
        sourceLawId: paneState ? paneState.lawId : "",
        sourceArticle: context ? context.article : "",
        sourceParagraph: context ? context.paragraph : "",
        text: refText,
        targetLawId: member.lawId,
        targetSlot: slot,
        targetArticle: ref.article,
        targetParagraph: ref.paragraph || ""
      });
    }
  }

  /** Scan for 別表 references and create appdx links */
  function scanAppdxPattern(text, regex, group, replacements, generated, paneState, context) {
    regex.lastIndex = 0;
    var m;
    while ((m = regex.exec(text)) !== null) {
      var prefix = m[1] || "";   // "令", "施行令", or ""
      var appdxRef = m[2];       // "別表第一の一" etc.
      var start = m.index;
      var end = start + m[0].length;
      if (isOverlappingReplacements(replacements, start, end)) continue;

      var targetSlot;
      if (prefix) {
        // "令" or "施行令" -> enforcementOrder
        targetSlot = "enforcementOrder";
        if (!group || !group[targetSlot]) continue;
      } else {
        // No prefix -> same law (self)
        targetSlot = "self";
      }

      var link = '<a class="ref-link" data-ref-type="appdx"';
      link += ' data-target-slot="' + targetSlot + '"';
      link += ' data-appdx="' + escapeAttr(appdxRef) + '"';
      link += ' href="#">' + escapeHtml(m[0]) + '</a>';

      replacements.push({ start: start, end: end, replacement: link });

      var targetLawId = "";
      if (targetSlot === "self") {
        targetLawId = paneState ? paneState.lawId : "";
      } else if (group && group[targetSlot]) {
        targetLawId = group[targetSlot].lawId || "";
      }
      generated.push({
        sourceLawId: paneState ? paneState.lawId : "",
        sourceArticle: context ? context.article : "",
        sourceParagraph: context ? context.paragraph : "",
        text: m[0],
        targetLawId: targetLawId,
        targetSlot: targetSlot,
        targetAppdx: appdxRef,
        targetArticle: "",
        targetParagraph: ""
      });
    }
  }

  function parseGroupRef(text) {
    var result = { article: "", paragraph: "", item: "" };
    var artNum = KanjiNumber.parseArticleRef(text);
    if (artNum) result.article = artNum;
    var paraNum = KanjiNumber.parseParagraphRef(text);
    if (paraNum) result.paragraph = paraNum;
    var itemNum = KanjiNumber.parseItemRef(text);
    if (itemNum) result.item = itemNum;
    return result;
  }

  function isOverlappingReplacements(replacements, start, end) {
    for (var i = 0; i < replacements.length; i++) {
      if (start < replacements[i].end && end > replacements[i].start) return true;
    }
    return false;
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function escapeAttr(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function persistAutoLinks(group, newlyGenerated) {
    var data = DecorationStore.getOrCreateGroup(group.id, group.name);
    var prevStored = (data.autoLinks && data.autoLinks.links) || [];

    // Set of sourceLawIds that were freshly regenerated
    var newLawIds = {};
    var freshLinks = newlyGenerated || [];
    for (var i = 0; i < freshLinks.length; i++) {
      var id = freshLinks[i].sourceLawId;
      if (id) newLawIds[id] = true;
    }
    // Keep previously stored links for laws NOT in this generation run
    var merged = [];
    for (var j = 0; j < prevStored.length; j++) {
      if (!newLawIds[prevStored[j].sourceLawId]) merged.push(prevStored[j]);
    }
    for (var k = 0; k < freshLinks.length; k++) merged.push(freshLinks[k]);

    data.autoLinks = {
      generatedAt: new Date().toISOString(),
      links: merged
    };
    DecorationStore.saveGroup(group.id, data);
  }

  /** Return the slot name ("law" / "enforcementOrder" / "enforcementRegulation") that a lawId belongs to within a group */
  function slotOfLawId(group, lawId) {
    if (!group || !lawId) return "";
    if (group.law && group.law.lawId === lawId) return "law";
    if (group.enforcementOrder && group.enforcementOrder.lawId === lawId) return "enforcementOrder";
    if (group.enforcementRegulation && group.enforcementRegulation.lawId === lawId) return "enforcementRegulation";
    return "";
  }

  /** Build an index: articleNum → full article textContent (built once per doc).
   *  Excludes Articles inside <SupplProvision> (附則) so Main-body articles aren't overwritten. */
  function buildArticleIndex(doc) {
    if (!doc) return {};
    if (doc.__articleIndex) return doc.__articleIndex;
    var idx = {};
    var articles = doc.querySelectorAll("Article");
    for (var i = 0; i < articles.length; i++) {
      var art = articles[i];
      // Skip 附則 (SupplProvision) articles - they can share Num with main-body articles
      if (art.closest && art.closest("SupplProvision")) continue;
      var artNum = art.getAttribute("Num") || "";
      // First-come-wins: don't overwrite if already set
      if (!(artNum in idx)) idx[artNum] = art.textContent || "";
    }
    try { Object.defineProperty(doc, "__articleIndex", { value: idx, enumerable: false }); }
    catch (e) { doc.__articleIndex = idx; }
    return idx;
  }

  /** Return the full text of Article (all Paragraph/Item/Sentence descendants) */
  function getArticleTextFromDoc(doc, article) {
    if (!doc) return "";
    var idx = buildArticleIndex(doc);
    return idx[String(article)] || "";
  }

  /**
   * 逆リンク一括作成:
   * For auto links whose (source slot, text prefix) is in {A,B,C}, swap source↔target, then look up
   * the swapped source paragraph's text for "政令" / "省令" keyword.
   * If found, register a reverse link entry (kind:"reverse", text=keyword).
   */
  function createReverseLinks() {
    var group = GroupManager.getSelectedGroup();
    if (!group) { App.showToast("Select a group first."); return; }

    var xmlCache = App.getXmlCache();
    var docCache = {};
    function getDoc(lawId) {
      if (!lawId) return null;
      if (docCache.hasOwnProperty(lawId)) return docCache[lawId];
      var xmlText = xmlCache[lawId];
      if (!xmlText) { docCache[lawId] = null; return null; }
      try {
        var parsed = new DOMParser().parseFromString(xmlText, "application/xml");
        if (!parsed || parsed.querySelector("parsererror")) { docCache[lawId] = null; return null; }
        docCache[lawId] = parsed;
        return parsed;
      } catch (e) { docCache[lawId] = null; return null; }
    }
    var data = DecorationStore.getOrCreateGroup(group.id, group.name);
    var existing = (data.autoLinks && data.autoLinks.links) || [];

    // Dedupe key = sourceLawId|sourceArticle|sourceParagraph|text
    var existingKeys = {};
    for (var e0 = 0; e0 < existing.length; e0++) {
      var ek = existing[e0];
      existingKeys[(ek.sourceLawId || "") + "|" + (ek.sourceArticle || "") + "|" + (ek.sourceParagraph || "") + "|" + (ek.text || "")] = true;
    }

    var added = 0;
    var skipped = 0;
    var newEntries = [];

    for (var i = 0; i < existing.length; i++) {
      var al = existing[i];
      if (al.kind === "reverse") continue; // never process an already-reverse entry
      var srcSlot = slotOfLawId(group, al.sourceLawId);
      var text = al.text || "";
      var category = "";
      var keyword = "";
      if (srcSlot === "enforcementOrder" && text.indexOf("法第") === 0) {
        category = "A"; keyword = "政令";
      } else if (srcSlot === "enforcementRegulation" && text.indexOf("法第") === 0) {
        category = "B"; keyword = "省令";
      } else if (srcSlot === "enforcementRegulation" && text.indexOf("令第") === 0) {
        category = "C"; keyword = "省令";
      } else {
        continue;
      }

      if (!al.targetLawId || !al.targetArticle) { skipped++; continue; }

      // Swap
      var newSourceLawId = al.targetLawId;
      var newSourceArticle = al.targetArticle;
      var newSourceParagraph = al.targetParagraph || "1";
      var newTargetLawId = al.sourceLawId;
      var newTargetArticle = al.sourceArticle;
      var newTargetParagraph = al.sourceParagraph || "";

      // Look up the full Article text (all Paragraphs/Items/Sentences, excludes 附則)
      var artText = getArticleTextFromDoc(getDoc(newSourceLawId), newSourceArticle);
      if (!artText || artText.indexOf(keyword) < 0) { skipped++; continue; }

      var dedupKey = newSourceLawId + "|" + newSourceArticle + "|" + newSourceParagraph + "|" + keyword;
      if (existingKeys[dedupKey]) { skipped++; continue; }
      existingKeys[dedupKey] = true;

      // Determine targetSlot from newTargetLawId
      var newTargetSlot = slotOfLawId(group, newTargetLawId);

      newEntries.push({
        kind: "reverse",
        sourceLawId: newSourceLawId,
        sourceLawName: (function () {
          var s = slotOfLawId(group, newSourceLawId);
          return (s && group[s] && group[s].lawName) || "";
        })(),
        sourceArticle: newSourceArticle,
        sourceParagraph: newSourceParagraph,
        text: keyword,
        targetLawId: newTargetLawId,
        targetSlot: newTargetSlot,
        targetArticle: newTargetArticle,
        targetParagraph: newTargetParagraph
      });
      added++;
    }

    if (newEntries.length > 0) {
      Array.prototype.push.apply(existing, newEntries);
      data.autoLinks = {
        generatedAt: (data.autoLinks && data.autoLinks.generatedAt) || new Date().toISOString(),
        links: existing
      };
      DecorationStore.saveGroup(group.id, data);
    }

    // Apply reverse links to existing DOM (no full re-render → avoids long hang)
    if (typeof DecorationUI !== "undefined" && DecorationUI.applyGroupDecorations) {
      DecorationUI.applyGroupDecorations(group.id);
    }
    if (typeof DecorationUI !== "undefined") DecorationUI.showManageView();
    App.showToast("Created " + added + " reverse links. (Skipped " + skipped + ")");
  }

  /** Collect auto (group) links from the current DOM */
  function collectFromDOM() {
    var results = [];
    var panes = App.getPanes();
    for (var i = 0; i < panes.length; i++) {
      if (!panes[i]) continue;
      var paneEl = document.getElementById("pane-" + i);
      if (!paneEl) continue;
      var links = paneEl.querySelectorAll('.ref-link[data-ref-type="group"]');
      for (var j = 0; j < links.length; j++) {
        var el = links[j];
        var context = App.getRefContext(el);
        results.push({
          sourceLawId: panes[i].lawId || "",
          sourceLawName: panes[i].lawName || "",
          sourceArticle: context.article || "",
          sourceParagraph: context.paragraph || "",
          text: el.textContent || "",
          targetSlot: el.getAttribute("data-target-slot") || "",
          targetArticle: el.getAttribute("data-article") || "",
          targetParagraph: el.getAttribute("data-paragraph") || ""
        });
      }
    }
    return results;
  }

  return {
    createLinks: createLinks, createReverseLinks: createReverseLinks,
    linkifyGroupRefs: linkifyGroupRefs,
    collectFromDOM: collectFromDOM, getAllAutoLinks: getAllAutoLinks,
    persistAutoLinks: persistAutoLinks, processPane: processPane
  };
})();
/**
 * decoration-ui.js
 * Manual decoration link registration dialog.
 */
var DecorationUI = (function () {

  function showDialog() {
    var group = GroupManager.getSelectedGroup();
    if (!group) { App.showToast("Select a group first."); return; }

    var dialog = document.getElementById("deco-dialog");
    if (!dialog) return;

    populateSelects(group);
    dialog.showModal();

    var cancelBtn = document.getElementById("deco-cancel");
    if (cancelBtn) cancelBtn.onclick = function () { dialog.close(); };

    var form = document.getElementById("deco-form");
    form.onsubmit = function (e) {
      e.preventDefault();
      var result = collectFormData(group);
      if (!result) return;
      saveDecoration(group, result);
      applyDecorationToPane(result);
      dialog.close();
      App.showToast("Decoration registered.");
    };
  }

  function populateSelects(group) {
    var sourceSel = document.getElementById("deco-source-law");
    var targetSel = document.getElementById("deco-target-law");
    if (!sourceSel || !targetSel) return;

    var members = getGroupMembers(group);
    sourceSel.innerHTML = "";
    targetSel.innerHTML = "";

    for (var i = 0; i < members.length; i++) {
      var m = members[i];
      var opt1 = document.createElement("option");
      opt1.value = m.lawId;
      opt1.textContent = "[" + m.slotLabel + "] " + m.lawName;
      sourceSel.appendChild(opt1);

      var opt2 = document.createElement("option");
      opt2.value = m.lawId;
      opt2.textContent = "[" + m.slotLabel + "] " + m.lawName;
      targetSel.appendChild(opt2);
    }
  }

  function getGroupMembers(group) {
    var members = [];
    var slots = [
      { key: "law", label: "Law" },
      { key: "enforcementOrder", label: "Order" },
      { key: "enforcementRegulation", label: "Reg" }
    ];
    for (var i = 0; i < slots.length; i++) {
      var data = group[slots[i].key];
      if (data) {
        members.push({ lawId: data.lawId, lawName: data.lawName, slotLabel: slots[i].label });
      }
    }
    for (var j = 0; j < group.notifications.length; j++) {
      var n = group.notifications[j];
      members.push({ lawId: n.lawId || n.id, lawName: n.lawName || n.id, slotLabel: "Notice" });
    }
    return members;
  }

  /** Look up group member (including notifications) by lawId */
  function findGroupMember(group, lawId) {
    if (!group || !lawId) return null;
    var slots = ["law", "enforcementOrder", "enforcementRegulation"];
    for (var i = 0; i < slots.length; i++) {
      var m = group[slots[i]];
      if (m && m.lawId === lawId) return m;
    }
    var notifs = group.notifications || [];
    for (var j = 0; j < notifs.length; j++) {
      var n = notifs[j];
      if ((n.lawId || n.id) === lawId) return n;
    }
    return null;
  }

  function isHtmlMember(group, lawId) {
    var m = findGroupMember(group, lawId);
    return !!(m && m.isHtml);
  }

  function collectFormData(group) {
    var sourceLawId = document.getElementById("deco-source-law").value;
    var sourceArticle = document.getElementById("deco-source-article").value.trim();
    var sourceParagraph = document.getElementById("deco-source-paragraph").value.trim() || "1";
    var word = document.getElementById("deco-word").value.trim();
    var targetLawId = document.getElementById("deco-target-law").value;
    var targetArticle = document.getElementById("deco-target-article").value.trim();
    var targetParaEl = document.getElementById("deco-target-paragraph");
    var targetParagraph = targetParaEl ? targetParaEl.value.trim() : "";

    var srcIsHtml = isHtmlMember(group, sourceLawId);
    var tgtIsHtml = isHtmlMember(group, targetLawId);

    // Required: source law, target law, word
    if (!sourceLawId || !targetLawId || !word) {
      App.showToast("Source Law, Target Law, and Word are required.");
      return null;
    }
    // Article required only for non-HTML members (HTML notices have no structured article)
    if (!srcIsHtml && !sourceArticle) {
      App.showToast("Please fill in Source Article (not required for HTML notices).");
      return null;
    }
    if (!tgtIsHtml && !targetArticle) {
      App.showToast("Please fill in Target Article (not required for HTML notices).");
      return null;
    }

    return {
      sourceLawId: sourceLawId,
      sourceArticle: sourceArticle,
      sourceParagraph: sourceParagraph,
      word: word,
      targetLawId: targetLawId,
      targetArticle: targetArticle,
      targetParagraph: targetParagraph
    };
  }

  function saveDecoration(group, data) {
    var decoData = DecorationStore.loadGroup(group.id);
    if (!decoData) {
      decoData = DecorationStore.createGroupEmpty(group.id, group.name);
    }

    if (!decoData.decorations[data.sourceLawId]) {
      decoData.decorations[data.sourceLawId] = {};
    }

    // For HTML sources, use a single "html" key (no article structure)
    var srcIsHtml = isHtmlMember(group, data.sourceLawId);
    var key = srcIsHtml ? "html" : ("article-" + data.sourceArticle + "-paragraph-" + data.sourceParagraph);
    if (!decoData.decorations[data.sourceLawId][key]) {
      decoData.decorations[data.sourceLawId][key] = { customLinks: [] };
    }

    decoData.decorations[data.sourceLawId][key].customLinks.push({
      word: data.word,
      targetLawId: data.targetLawId,
      targetArticle: data.targetArticle,
      targetParagraph: data.targetParagraph || "",
      note: ""
    });

    DecorationStore.saveGroup(group.id, decoData);
  }

  function applyDecorationToPane(data) {
    var paneIndex = App.findPaneByLawId(data.sourceLawId);
    if (paneIndex < 0) return;

    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var contentEl = paneEl.querySelector(".pane-content");
    if (!contentEl) return;

    // For HTML panes (no article structure), search in the whole content
    var panes = App.getPanes();
    if (panes[paneIndex] && panes[paneIndex].isHtml) {
      highlightWord(contentEl, data.word, data.targetLawId, data.targetArticle, data.targetParagraph);
      return;
    }

    var targetId = "article-" + data.sourceArticle + "-paragraph-" + data.sourceParagraph;
    var paraEl = contentEl.querySelector("#" + CSS.escape(targetId));
    if (!paraEl) {
      targetId = "article-" + data.sourceArticle;
      paraEl = contentEl.querySelector("#" + CSS.escape(targetId));
    }
    if (!paraEl) return;

    highlightWord(paraEl, data.word, data.targetLawId, data.targetArticle, data.targetParagraph);
  }

  function highlightWord(container, word, targetLawId, targetArticle, targetParagraph, extraAttrs) {
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
    var node;
    while ((node = walker.nextNode())) {
      var idx = node.textContent.indexOf(word);
      if (idx < 0) continue;

      var before = node.textContent.substring(0, idx);
      var after = node.textContent.substring(idx + word.length);

      var span = document.createElement("span");
      span.className = "custom-deco-link";
      span.setAttribute("data-target-law-id", targetLawId);
      span.setAttribute("data-target-article", targetArticle || "");
      if (targetParagraph) span.setAttribute("data-target-paragraph", targetParagraph);
      if (extraAttrs) {
        for (var k in extraAttrs) {
          if (Object.prototype.hasOwnProperty.call(extraAttrs, k)) {
            span.setAttribute(k, extraAttrs[k]);
          }
        }
      }
      span.textContent = word;

      var parent = node.parentNode;
      if (before) parent.insertBefore(document.createTextNode(before), node);
      parent.insertBefore(span, node);
      if (after) parent.insertBefore(document.createTextNode(after), node);
      parent.removeChild(node);
      break;
    }
  }

  /** Wrap ALL occurrences of `word` within the container in custom-deco-link spans. Returns count wrapped. */
  function highlightAllOccurrences(container, word, targetLawId, targetArticle, targetParagraph, extraAttrs) {
    if (!word) return 0;
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
    var nodes = [];
    var n;
    while ((n = walker.nextNode())) {
      var parent = n.parentNode;
      while (parent && parent !== container) {
        if (parent.classList && (parent.classList.contains("custom-deco-link") || parent.classList.contains("ref-link"))) break;
        parent = parent.parentNode;
      }
      if (parent && parent !== container) continue;
      if (n.textContent.indexOf(word) >= 0) nodes.push(n);
    }
    var wrapCount = 0;
    for (var k = 0; k < nodes.length; k++) {
      wrapCount += wrapAllInTextNode(nodes[k], word, targetLawId, targetArticle, targetParagraph, extraAttrs);
    }
    return wrapCount;
  }

  function wrapAllInTextNode(node, word, targetLawId, targetArticle, targetParagraph, extraAttrs) {
    var text = node.textContent;
    var parent = node.parentNode;
    if (!parent) return 0;
    var pos = 0;
    var count = 0;
    var frag = document.createDocumentFragment();
    while (true) {
      var idx = text.indexOf(word, pos);
      if (idx < 0) {
        if (pos < text.length) frag.appendChild(document.createTextNode(text.substring(pos)));
        break;
      }
      if (idx > pos) frag.appendChild(document.createTextNode(text.substring(pos, idx)));
      var span = document.createElement("span");
      span.className = "custom-deco-link";
      span.setAttribute("data-target-law-id", targetLawId);
      span.setAttribute("data-target-article", targetArticle || "");
      if (targetParagraph) span.setAttribute("data-target-paragraph", targetParagraph);
      if (extraAttrs) {
        for (var a in extraAttrs) {
          if (Object.prototype.hasOwnProperty.call(extraAttrs, a)) span.setAttribute(a, extraAttrs[a]);
        }
      }
      span.textContent = word;
      frag.appendChild(span);
      pos = idx + word.length;
      count++;
    }
    parent.replaceChild(frag, node);
    return count;
  }

  /** Apply reverse auto links (kind:"reverse") to the DOM as custom-deco-link spans. */
  function applyReverseAutoLinks(groupId) {
    var group = GroupManager.findGroup(groupId);
    if (!group) return;
    var decoData = DecorationStore.loadGroup(groupId);
    var links = (decoData && decoData.autoLinks && decoData.autoLinks.links) || [];
    if (links.length === 0) return;

    var diag = { total: 0, paneMiss: 0, paraMiss: 0, wrapped: 0 };
    var panes = App.getPanes();
    for (var i = 0; i < links.length; i++) {
      var link = links[i];
      if (link.kind !== "reverse") continue;
      diag.total++;
      var paneIndex = App.findPaneByLawId(link.sourceLawId);
      if (paneIndex < 0) { diag.paneMiss++; continue; }

      var paneEl = document.getElementById("pane-" + paneIndex);
      if (!paneEl) { diag.paneMiss++; continue; }
      var contentEl = paneEl.querySelector(".pane-content");
      if (!contentEl) { diag.paneMiss++; continue; }

      var extra = { "data-reverse": "1" };
      if (panes[paneIndex] && panes[paneIndex].isHtml) {
        highlightAllOccurrences(contentEl, link.text, link.targetLawId, link.targetArticle, link.targetParagraph, extra);
        diag.wrapped++;
        continue;
      }

      var targetId = "article-" + link.sourceArticle + "-paragraph-" + (link.sourceParagraph || "1");
      var paraEl = contentEl.querySelector("#" + CSS.escape(targetId));
      if (!paraEl) {
        targetId = "article-" + link.sourceArticle;
        paraEl = contentEl.querySelector("#" + CSS.escape(targetId));
      }
      if (!paraEl) { diag.paraMiss++; continue; }

      highlightAllOccurrences(paraEl, link.text, link.targetLawId, link.targetArticle, link.targetParagraph, extra);
      diag.wrapped++;
    }
  }

  // Apply all stored decorations for a group on load
  function applyGroupDecorations(groupId) {
    var group = GroupManager.findGroup(groupId);
    if (!group) return;
    var decoData = DecorationStore.loadGroup(groupId);
    // Always attempt reverse auto-link application (autoLinks is separate from decorations)
    applyReverseAutoLinks(groupId);
    if (!decoData || !decoData.decorations) return;

    var panes = App.getPanes();
    var lawIds = Object.keys(decoData.decorations);
    for (var i = 0; i < lawIds.length; i++) {
      var lawId = lawIds[i];
      var paneIndex = App.findPaneByLawId(lawId);
      if (paneIndex < 0) continue;

      var paneEl = document.getElementById("pane-" + paneIndex);
      if (!paneEl) continue;
      var contentEl = paneEl.querySelector(".pane-content");
      if (!contentEl) continue;

      var articles = decoData.decorations[lawId];
      var keys = Object.keys(articles);

      // For HTML panes, apply all links to the whole content
      if (panes[paneIndex] && panes[paneIndex].isHtml) {
        for (var j = 0; j < keys.length; j++) {
          var entry = articles[keys[j]];
          if (!entry.customLinks) continue;
          for (var k = 0; k < entry.customLinks.length; k++) {
            var cl = entry.customLinks[k];
            highlightWord(contentEl, cl.word, cl.targetLawId, cl.targetArticle, cl.targetParagraph);
          }
        }
        continue;
      }

      for (var j = 0; j < keys.length; j++) {
        var entry = articles[keys[j]];
        if (!entry.customLinks) continue;
        var paraEl = contentEl.querySelector("#" + CSS.escape(keys[j]));
        if (!paraEl) continue;

        for (var k = 0; k < entry.customLinks.length; k++) {
          var cl = entry.customLinks[k];
          highlightWord(paraEl, cl.word, cl.targetLawId, cl.targetArticle, cl.targetParagraph);
        }
      }
    }
  }

  // --- Manage Deco: show list in a pane ---

  function showManageView() {
    var MANAGE_PANE = 3;
    var paneEl = document.getElementById("pane-" + MANAGE_PANE);
    if (!paneEl) return;
    var titleEl = paneEl.querySelector(".pane-title");
    var contentEl = paneEl.querySelector(".pane-content");
    if (!contentEl) return;

    var group = GroupManager.getSelectedGroup();
    if (!group) {
      if (titleEl) titleEl.textContent = "Link Manager";
      contentEl.innerHTML = '<div class="deco-manage"><div class="deco-manage-header"><h2 class="deco-manage-title">Link Manager</h2></div><p class="deco-manage-empty">Select a group to view links.</p></div>';
      return;
    }

    // Sync DOM-collected links into storage so manage view shows all persisted data
    if (typeof App !== "undefined" && App.syncAllLinksToStorage) {
      App.syncAllLinksToStorage();
    }

    var decoData = DecorationStore.loadGroup(group.id);
    if (titleEl) titleEl.textContent = "Link Manager: " + group.name;
    contentEl.innerHTML = buildManageHtml(decoData, group);
    attachManageEvents(contentEl, group);
  }

  function buildManageHtml(decoData, group) {
    var html = '<div class="deco-manage">';
    html += '<div class="deco-manage-header"><h2 class="deco-manage-title">Link List</h2>';
    html += '<button class="btn-small deco-add-link-btn">+ Add Link</button></div>';
    html += '<div class="deco-manage-actions">';
    html += '<button class="btn-small deco-edit-btn" disabled>編集</button> ';
    html += '<button class="btn-small btn-danger deco-delete-btn" disabled>Delete</button> ';
    html += '<button class="btn-small deco-reverse-btn" disabled>逆編集</button>';
    html += '</div>';

    var hasCustom = decoData && decoData.decorations && Object.keys(decoData.decorations).length > 0;
    var autoLinksFromDOM = (typeof GroupLinker !== "undefined") ? GroupLinker.getAllAutoLinks(group) : [];
    var hasAuto = autoLinksFromDOM.length > 0;
    var importLinksFromDOM = (typeof App !== "undefined" && App.getAllImportLinks) ? App.getAllImportLinks() : {};
    var hasImport = Object.keys(importLinksFromDOM).length > 0;

    if (!hasCustom && !hasAuto && !hasImport) {
      html += '<p class="deco-manage-empty">No decorations registered.</p>';
      html += '</div>';
      return html;
    }

    var rowIdx = 0;
    html += '<table class="deco-manage-table">';
    html += '<thead><tr>';
    html += '<th></th><th>Source Law</th><th>Location</th><th>Word/Text</th>';
    html += '<th>Target Law</th><th>Target Art.</th><th>Type</th>';
    html += '</tr></thead><tbody>';

    // Custom links
    if (hasCustom) {
      var lawIds = Object.keys(decoData.decorations);
      for (var i = 0; i < lawIds.length; i++) {
        var lawId = lawIds[i];
        var lawName = resolveLawName(group, lawId);
        var articles = decoData.decorations[lawId];
        var keys = Object.keys(articles);
        for (var j = 0; j < keys.length; j++) {
          var location = keys[j];
          var entry = articles[location];
          if (!entry.customLinks) continue;
          for (var k = 0; k < entry.customLinks.length; k++) {
            var cl = entry.customLinks[k];
            var targetName = resolveLawName(group, cl.targetLawId);
            html += '<tr data-type="custom" data-source-law="' + escapeAttr(lawId) + '"';
            html += ' data-location="' + escapeAttr(location) + '"';
            html += ' data-word="' + escapeAttr(cl.word || "") + '"';
            html += ' data-target-law="' + escapeAttr(cl.targetLawId || "") + '"';
            html += ' data-target-article="' + escapeAttr(cl.targetArticle || "") + '"';
            html += ' data-target-paragraph="' + escapeAttr(cl.targetParagraph || "") + '"';
            html += ' data-index="' + k + '">';
            html += '<td><input type="radio" name="deco-row-sel" value="' + (rowIdx++) + '"></td>';
            html += '<td>' + escapeHtml(lawName) + '</td>';
            html += '<td>' + escapeHtml(formatLocation(location)) + '</td>';
            html += '<td>' + escapeHtml(cl.word) + '</td>';
            html += '<td>' + escapeHtml(targetName) + '</td>';
            html += '<td>' + escapeHtml(cl.targetArticle || "") + (cl.targetParagraph ? " Para." + escapeHtml(cl.targetParagraph) : "") + '</td>';
            html += '<td><span class="deco-type-badge deco-type-custom">Custom</span></td></tr>';
          }
        }
      }
    }

    // Auto / Auto_R links (Auto first, then Auto_R)
    if (hasAuto) {
      var renderAutoRow = function (al, a, isReverse) {
        var alSourceName = resolveLawName(group, al.sourceLawId);
        var alTargetName = isReverse
          ? (resolveLawName(group, al.targetLawId) || resolveSlotName(group, al.targetSlot))
          : resolveSlotName(group, al.targetSlot);
        var alLocation = al.sourceArticle ? "Art." + al.sourceArticle : "";
        if (al.sourceParagraph) alLocation += " Para." + al.sourceParagraph;
        var badgeClass = isReverse ? "deco-type-auto_r" : "deco-type-auto";
        var badgeText = isReverse ? "Auto_R" : "Auto";
        var row = '<tr data-type="auto" data-auto-index="' + a + '"';
        row += ' data-source-law="' + escapeAttr(al.sourceLawId || "") + '"';
        row += ' data-source-article="' + escapeAttr(al.sourceArticle || "") + '"';
        row += ' data-source-paragraph="' + escapeAttr(al.sourceParagraph || "") + '"';
        row += ' data-text="' + escapeAttr(al.text || "") + '"';
        row += ' data-target-law="' + escapeAttr(al.targetLawId || "") + '"';
        row += ' data-target-article="' + escapeAttr(al.targetArticle || "") + '"';
        row += ' data-target-paragraph="' + escapeAttr(al.targetParagraph || "") + '">';
        row += '<td><input type="radio" name="deco-row-sel" value="' + (rowIdx++) + '"></td>';
        row += '<td>' + escapeHtml(alSourceName) + '</td>';
        row += '<td>' + escapeHtml(alLocation) + '</td>';
        row += '<td>' + escapeHtml(al.text) + '</td>';
        row += '<td>' + escapeHtml(alTargetName) + '</td>';
        row += '<td>' + escapeHtml(al.targetArticle) + '</td>';
        row += '<td><span class="deco-type-badge ' + badgeClass + '">' + badgeText + '</span></td></tr>';
        return row;
      };
      for (var a = 0; a < autoLinksFromDOM.length; a++) {
        if (autoLinksFromDOM[a].kind === "reverse") continue;
        html += renderAutoRow(autoLinksFromDOM[a], a, false);
      }
      for (var ar = 0; ar < autoLinksFromDOM.length; ar++) {
        if (autoLinksFromDOM[ar].kind !== "reverse") continue;
        html += renderAutoRow(autoLinksFromDOM[ar], ar, true);
      }
    }

    // Import links
    if (hasImport) {
      var importLawIds = Object.keys(importLinksFromDOM);
      for (var il = 0; il < importLawIds.length; il++) {
        var impLawId = importLawIds[il];
        var impLawName = resolveLawName(group, impLawId);
        var impLinks = importLinksFromDOM[impLawId];
        for (var m = 0; m < impLinks.length; m++) {
          var imp = impLinks[m];
          html += '<tr data-type="import" data-import-law="' + escapeAttr(impLawId) + '" data-import-index="' + m + '"';
          html += ' data-source-law="' + escapeAttr(impLawId) + '"';
          html += ' data-source-article="' + escapeAttr(imp.sourceArticle || "") + '"';
          html += ' data-source-paragraph="' + escapeAttr(imp.sourceParagraph || "") + '"';
          html += ' data-text="' + escapeAttr(imp.text || "") + '"';
          html += ' data-target-law="' + escapeAttr(imp.targetLawId || impLawId) + '"';
          html += ' data-target-article="' + escapeAttr(imp.targetArticle || "") + '"';
          html += ' data-target-paragraph="' + escapeAttr(imp.targetParagraph || "") + '">';
          html += '<td><input type="radio" name="deco-row-sel" value="' + (rowIdx++) + '"></td>';
          html += '<td>' + escapeHtml(impLawName) + '</td>';
          html += '<td>' + escapeHtml(imp.sourceArticle ? "Art." + imp.sourceArticle : "") + '</td>';
          html += '<td>' + escapeHtml(imp.text) + '</td>';
          html += '<td>' + escapeHtml(impLawName) + '</td>';
          html += '<td>' + escapeHtml(imp.targetArticle) + '</td>';
          html += '<td><span class="deco-type-badge deco-type-import">Import</span></td></tr>';
        }
      }
    }

    html += '</tbody></table>';
    html += '</div>';
    return html;
  }

  function resolveSlotName(group, slot) {
    var slotLabels = { law: "Law", enforcementOrder: "Order", enforcementRegulation: "Reg", notification: "Notice" };
    return slotLabels[slot] || slot;
  }

  function resolveLawName(group, lawId) {
    var slotLabels = { law: "Law", enforcementOrder: "Order", enforcementRegulation: "Reg" };
    var slots = ["law", "enforcementOrder", "enforcementRegulation"];
    for (var i = 0; i < slots.length; i++) {
      var m = group[slots[i]];
      if (m && m.lawId === lawId) return slotLabels[slots[i]];
    }
    for (var j = 0; j < group.notifications.length; j++) {
      var n = group.notifications[j];
      if ((n.lawId || n.id) === lawId) return "Notice";
    }
    return lawId;
  }

  function formatLocation(loc) {
    return loc.replace(/^article-/, "Art.").replace(/-paragraph-/, " Para.");
  }

  function getSelectedRow(container) {
    var radio = container.querySelector('input[name="deco-row-sel"]:checked');
    if (!radio) return null;
    return radio.closest("tr");
  }

  function attachManageEvents(container, group) {
    // Enable/disable action buttons based on radio selection
    container.addEventListener("change", function (e) {
      if (e.target.name === "deco-row-sel") {
        var btns = container.querySelectorAll(".deco-manage-actions .btn-small");
        for (var b = 0; b < btns.length; b++) btns[b].disabled = false;
      }
    });

    container.addEventListener("click", function (e) {
      var addLinkBtn = e.target.closest(".deco-add-link-btn");
      if (addLinkBtn) {
        e.preventDefault();
        handleAddLinkFromManage(group, container);
        return;
      }

      var row = getSelectedRow(container);

      var deleteBtn = e.target.closest(".deco-delete-btn");
      if (deleteBtn) {
        e.preventDefault();
        if (!row) { App.showToast("行を選択してください。"); return; }
        var rowType = row.getAttribute("data-type") || "custom";
        if (rowType === "auto") {
          handleAutoLinkDelete(row, group, container);
        } else if (rowType === "import") {
          handleImportLinkDelete(row, group, container);
        } else {
          handleDecoDelete(row, group, container);
        }
        return;
      }
      var reverseBtn = e.target.closest(".deco-reverse-btn");
      if (reverseBtn) {
        e.preventDefault();
        if (!row) { App.showToast("行を選択してください。"); return; }
        handleReverseLinkAdd(row, group, container);
        return;
      }
      var editBtn = e.target.closest(".deco-edit-btn");
      if (editBtn) {
        e.preventDefault();
        if (!row) { App.showToast("行を選択してください。"); return; }
        var editRowType = row.getAttribute("data-type") || "custom";
        if (editRowType === "auto") {
          handleAutoLinkEdit(row, group);
        } else if (editRowType === "import") {
          handleImportLinkEdit(row, group);
        } else {
          handleDecoEdit(row, group);
        }
        return;
      }
    });
  }

  function handleAddLinkFromManage(group, container) {
    var dialog = document.getElementById("deco-dialog");
    if (!dialog) return;
    populateSelects(group);

    // Clear form fields
    var artInput = document.getElementById("deco-source-article");
    var paraInput = document.getElementById("deco-source-paragraph");
    var wordInput = document.getElementById("deco-word");
    var tgtArtInput = document.getElementById("deco-target-article");
    var tgtParaInput = document.getElementById("deco-target-paragraph");
    if (artInput) artInput.value = "";
    if (paraInput) paraInput.value = "";
    if (wordInput) wordInput.value = "";
    if (tgtArtInput) tgtArtInput.value = "";
    if (tgtParaInput) tgtParaInput.value = "";

    dialog.showModal();

    var cancelBtn = document.getElementById("deco-cancel");
    if (cancelBtn) cancelBtn.onclick = function () { dialog.close(); };

    var form = document.getElementById("deco-form");
    form.onsubmit = function (e) {
      e.preventDefault();
      var result = collectFormData(group);
      if (!result) return;
      saveDecoration(group, result);
      applyDecorationToPane(result);
      dialog.close();
      App.showToast("Link registered.");
      // Refresh manage view
      var decoData = DecorationStore.loadGroup(group.id);
      container.innerHTML = buildManageHtml(decoData, group);
      attachManageEvents(container, group);
    };
  }

  function handleReverseLinkAdd(row, group, container) {
    if (!row) return;
    var dialog = document.getElementById("deco-dialog");
    if (!dialog) return;
    populateSelects(group);

    // Original source (from row) becomes the new target; original target becomes new source.
    var origSrcLaw = row.getAttribute("data-source-law") || "";
    var origTgtLaw = row.getAttribute("data-target-law") || "";
    var origTgtArt = row.getAttribute("data-target-article") || "";
    var origTgtPara = row.getAttribute("data-target-paragraph") || "";

    // Original source article/paragraph: derive from row attributes (auto/import) or from location (custom).
    var origSrcArt = row.getAttribute("data-source-article") || "";
    var origSrcPara = row.getAttribute("data-source-paragraph") || "";
    var location = row.getAttribute("data-location") || "";
    if ((!origSrcArt || !origSrcPara) && location) {
      var m = location.match(/^article-(.+?)-paragraph-(.+)$/);
      if (m) {
        if (!origSrcArt) origSrcArt = m[1];
        if (!origSrcPara) origSrcPara = m[2];
      }
    }

    var srcSel = document.getElementById("deco-source-law");
    var artInput = document.getElementById("deco-source-article");
    var paraInput = document.getElementById("deco-source-paragraph");
    var wordInput = document.getElementById("deco-word");
    var tgtSel = document.getElementById("deco-target-law");
    var tgtArtInput = document.getElementById("deco-target-article");
    var tgtParaInput = document.getElementById("deco-target-paragraph");

    // Swap: new source = original target, new target = original source
    if (srcSel) srcSel.value = origTgtLaw;
    if (artInput) artInput.value = origTgtArt;
    if (paraInput) paraInput.value = origTgtPara;
    if (wordInput) wordInput.value = "";
    if (tgtSel) tgtSel.value = origSrcLaw;
    if (tgtArtInput) tgtArtInput.value = origSrcArt;
    if (tgtParaInput) tgtParaInput.value = origSrcPara;

    dialog.showModal();

    var cancelBtn = document.getElementById("deco-cancel");
    if (cancelBtn) cancelBtn.onclick = function () { dialog.close(); };

    var form = document.getElementById("deco-form");
    form.onsubmit = function (e) {
      e.preventDefault();
      var result = collectFormData(group);
      if (!result) return;
      saveDecoration(group, result);
      applyDecorationToPane(result);
      dialog.close();
      App.showToast("Reverse link registered.");
      var decoData = DecorationStore.loadGroup(group.id);
      if (container) {
        container.innerHTML = buildManageHtml(decoData, group);
        attachManageEvents(container, group);
      } else {
        showManageView();
      }
    };
  }

  function handleDecoDelete(row, group, container) {
    var sourceLaw = row.getAttribute("data-source-law");
    var location = row.getAttribute("data-location");
    var index = parseInt(row.getAttribute("data-index"), 10);

    if (!confirm("Delete this decoration?")) return;

    var decoData = DecorationStore.loadGroup(group.id);
    if (!decoData || !decoData.decorations[sourceLaw] || !decoData.decorations[sourceLaw][location]) return;

    var links = decoData.decorations[sourceLaw][location].customLinks;
    if (index >= 0 && index < links.length) {
      links.splice(index, 1);
    }
    if (links.length === 0) {
      delete decoData.decorations[sourceLaw][location];
      if (Object.keys(decoData.decorations[sourceLaw]).length === 0) {
        delete decoData.decorations[sourceLaw];
      }
    }
    DecorationStore.saveGroup(group.id, decoData);
    container.innerHTML = buildManageHtml(decoData, group);
    attachManageEvents(container, group);
    refreshDecoInPanes(group);
    App.showToast("Decoration deleted.");
  }

  function handleDecoEdit(row, group) {
    var sourceLaw = row.getAttribute("data-source-law");
    var location = row.getAttribute("data-location");
    var index = parseInt(row.getAttribute("data-index"), 10);

    var decoData = DecorationStore.loadGroup(group.id);
    if (!decoData || !decoData.decorations[sourceLaw] || !decoData.decorations[sourceLaw][location]) return;
    var cl = decoData.decorations[sourceLaw][location].customLinks[index];
    if (!cl) return;

    var locParts = location.match(/^article-(.+?)-paragraph-(.+)$/);
    var artNum = locParts ? locParts[1] : "";
    var paraNum = locParts ? locParts[2] : "";

    var dialog = document.getElementById("deco-dialog");
    if (!dialog) return;
    populateSelects(group);

    var srcSel = document.getElementById("deco-source-law");
    var artInput = document.getElementById("deco-source-article");
    var paraInput = document.getElementById("deco-source-paragraph");
    var wordInput = document.getElementById("deco-word");
    var tgtSel = document.getElementById("deco-target-law");
    var tgtArtInput = document.getElementById("deco-target-article");
    var tgtParaInput = document.getElementById("deco-target-paragraph");

    if (srcSel) srcSel.value = sourceLaw;
    if (artInput) artInput.value = artNum;
    if (paraInput) paraInput.value = paraNum;
    if (wordInput) wordInput.value = cl.word;
    if (tgtSel) tgtSel.value = cl.targetLawId;
    if (tgtArtInput) tgtArtInput.value = cl.targetArticle;
    if (tgtParaInput) tgtParaInput.value = cl.targetParagraph || "";

    dialog.showModal();

    var cancelBtn = document.getElementById("deco-cancel");
    if (cancelBtn) cancelBtn.onclick = function () { dialog.close(); };

    var form = document.getElementById("deco-form");
    form.onsubmit = function (e) {
      e.preventDefault();
      var result = collectFormData(group);
      if (!result) return;

      // Reload latest data and update in one save to avoid stale/duplicate links.
      var latest = DecorationStore.loadGroup(group.id);
      if (!latest || !latest.decorations || !latest.decorations[sourceLaw] || !latest.decorations[sourceLaw][location]) return;

      var links = latest.decorations[sourceLaw][location].customLinks || [];
      if (!(index >= 0 && index < links.length)) return;
      links.splice(index, 1);
      if (links.length === 0) {
        delete latest.decorations[sourceLaw][location];
        if (Object.keys(latest.decorations[sourceLaw]).length === 0) {
          delete latest.decorations[sourceLaw];
        }
      }

      if (!latest.decorations[result.sourceLawId]) {
        latest.decorations[result.sourceLawId] = {};
      }
      var newKey = "article-" + result.sourceArticle + "-paragraph-" + result.sourceParagraph;
      if (!latest.decorations[result.sourceLawId][newKey]) {
        latest.decorations[result.sourceLawId][newKey] = { customLinks: [] };
      }
      latest.decorations[result.sourceLawId][newKey].customLinks.push({
        word: result.word,
        targetLawId: result.targetLawId,
        targetArticle: result.targetArticle,
        targetParagraph: result.targetParagraph || "",
        note: ""
      });

      DecorationStore.saveGroup(group.id, latest);
      dialog.close();
      refreshDecoInPanes(group);
      showManageView();
      App.showToast("Decoration updated.");
    };
  }

  function handleAutoLinkDelete(row, group, container) {
    var index = parseInt(row.getAttribute("data-auto-index"), 10);
    if (!confirm("Delete this auto link?")) return;
    var decoData = DecorationStore.loadGroup(group.id);
    if (!decoData || !decoData.autoLinks || !decoData.autoLinks.links) return;
    if (index >= 0 && index < decoData.autoLinks.links.length) {
      decoData.autoLinks.links.splice(index, 1);
    }
    DecorationStore.saveGroup(group.id, decoData);
    container.innerHTML = buildManageHtml(decoData, group);
    attachManageEvents(container, group);
    refreshDecoInPanes(group);
    App.showToast("Auto link deleted.");
  }

  function handleAutoLinkEdit(row, group) {
    var index = parseInt(row.getAttribute("data-auto-index"), 10);
    var decoData = DecorationStore.loadGroup(group.id);
    if (!decoData || !decoData.autoLinks || !decoData.autoLinks.links) return;
    var al = decoData.autoLinks.links[index];
    if (!al) return;

    var dialog = document.getElementById("deco-dialog");
    if (!dialog) return;
    populateSelects(group);

    var srcSel = document.getElementById("deco-source-law");
    var artInput = document.getElementById("deco-source-article");
    var paraInput = document.getElementById("deco-source-paragraph");
    var wordInput = document.getElementById("deco-word");
    var tgtSel = document.getElementById("deco-target-law");
    var tgtArtInput = document.getElementById("deco-target-article");
    var tgtParaInput = document.getElementById("deco-target-paragraph");

    if (srcSel) srcSel.value = al.sourceLawId;
    if (artInput) artInput.value = al.sourceArticle || "";
    if (paraInput) paraInput.value = al.sourceParagraph || "1";
    if (wordInput) wordInput.value = al.text || "";
    if (tgtSel) tgtSel.value = al.targetLawId || "";
    if (tgtArtInput) tgtArtInput.value = al.targetArticle || "";
    if (tgtParaInput) tgtParaInput.value = al.targetParagraph || "";

    dialog.showModal();

    var cancelBtn = document.getElementById("deco-cancel");
    if (cancelBtn) cancelBtn.onclick = function () { dialog.close(); };

    var form = document.getElementById("deco-form");
    form.onsubmit = function (e) {
      e.preventDefault();
      var result = collectFormData(group);
      if (!result) return;

      // Remove from autoLinks
      decoData.autoLinks.links.splice(index, 1);
      DecorationStore.saveGroup(group.id, decoData);

      // Save as customLink
      saveDecoration(group, result);
      dialog.close();
      refreshDecoInPanes(group);
      showManageView();
      App.showToast("Auto link converted to custom decoration.");
    };
  }

  function handleImportLinkEdit(row, group) {
    var impLawId = row.getAttribute("data-import-law") || "";
    var sourceArticle = row.getAttribute("data-source-article") || "";
    var sourceParagraph = row.getAttribute("data-source-paragraph") || "";
    var text = row.getAttribute("data-text") || "";
    var targetLawId = row.getAttribute("data-target-law") || impLawId;
    var targetArticle = row.getAttribute("data-target-article") || "";
    var targetParagraph = row.getAttribute("data-target-paragraph") || "";

    var dialog = document.getElementById("deco-dialog");
    if (!dialog) return;
    populateSelects(group);

    var srcSel = document.getElementById("deco-source-law");
    var artInput = document.getElementById("deco-source-article");
    var paraInput = document.getElementById("deco-source-paragraph");
    var wordInput = document.getElementById("deco-word");
    var tgtSel = document.getElementById("deco-target-law");
    var tgtArtInput = document.getElementById("deco-target-article");
    var tgtParaInput = document.getElementById("deco-target-paragraph");

    if (srcSel) srcSel.value = impLawId;
    if (artInput) artInput.value = sourceArticle;
    if (paraInput) paraInput.value = sourceParagraph || "1";
    if (wordInput) wordInput.value = text;
    if (tgtSel) tgtSel.value = targetLawId;
    if (tgtArtInput) tgtArtInput.value = targetArticle;
    if (tgtParaInput) tgtParaInput.value = targetParagraph;

    dialog.showModal();

    var cancelBtn = document.getElementById("deco-cancel");
    if (cancelBtn) cancelBtn.onclick = function () { dialog.close(); };

    var form = document.getElementById("deco-form");
    form.onsubmit = function (e) {
      e.preventDefault();
      var result = collectFormData(group);
      if (!result) return;
      saveDecoration(group, result);
      dialog.close();
      refreshDecoInPanes(group);
      showManageView();
      App.showToast("Import link converted to custom decoration.");
    };
  }

  function handleImportLinkDelete(row, group, container) {
    var impLawId = row.getAttribute("data-import-law");
    var index = parseInt(row.getAttribute("data-import-index"), 10);
    if (!confirm("Delete this import link?")) return;
    var decoData = DecorationStore.loadGroup(group.id);
    if (!decoData || !decoData.importLinks || !decoData.importLinks[impLawId]) return;
    var arr = decoData.importLinks[impLawId];
    if (index >= 0 && index < arr.length) {
      arr.splice(index, 1);
    }
    if (arr.length === 0) {
      delete decoData.importLinks[impLawId];
    }
    DecorationStore.saveGroup(group.id, decoData);
    container.innerHTML = buildManageHtml(decoData, group);
    attachManageEvents(container, group);
    App.showToast("Import link deleted.");
  }

  function refreshDecoInPanes(group) {
    var panes = App.getPanes();
    for (var i = 0; i < panes.length; i++) {
      if (!panes[i]) continue;
      if (panes[i].isHtml) {
        var htmlCache = App.getHtmlCache();
        var ht = htmlCache[panes[i].lawId];
        if (ht) App.renderHtml(i, ht, panes[i].lawName);
        continue;
      }
      if (!panes[i].xmlDoc) continue;
      App.renderLaw(i, panes[i].xmlDoc, {
        lawId: panes[i].lawId,
        lawTitle: panes[i].lawName,
        lawType: panes[i].lawType
      });
    }
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function escapeAttr(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  return {
    showDialog: showDialog,
    showManageView: showManageView,
    applyGroupDecorations: applyGroupDecorations
  };
})();
﻿/**
 * app.js
 * Main application: pane management, file loading, group integration, event handling.
 */
var App = (function () {
  var CONFIG = {
    MAX_PANES: 4,
    MANAGE_PANE: 3,   // Rightmost pane is dedicated to Link Manager (always displayed)
    SCROLL_BEHAVIOR: "smooth",
    EGOV_API_BASE: "https://laws.e-gov.go.jp/api/1/lawdata/"
  };
  var panes = [null, null, null, null];
  var xmlCache = {};
  var htmlCache = {};
  var lastSavedFileName = null;
  var lastFileHandle = null; // File System Access API handle for true overwrite

  function init() {
    GroupManager.init({
      onGroupSelect: handleGroupSelect,
      onMemberClick: handleMemberClick
    });
    setupToolbar();
    setupPaneEvents();
    setupDragAndDrop();
    // Render Manage Link view in the dedicated rightmost pane on startup
    if (typeof DecorationUI !== "undefined") DecorationUI.showManageView();
  }

  // --- Toolbar ---

  function setupToolbar() {
    var newGroupBtn = document.getElementById("btn-new-group");
    if (newGroupBtn) {
      newGroupBtn.addEventListener("click", function () {
        var name = prompt("Group name:");
        if (name && name.trim()) GroupManager.createGroup(name.trim());
      });
    }

    var saveGroupBtn = document.getElementById("btn-save-group");
    if (saveGroupBtn) {
      saveGroupBtn.addEventListener("click", function () { saveGroupJSON(); });
    }

    var overwriteBtn = document.getElementById("btn-overwrite-save");
    if (overwriteBtn) {
      overwriteBtn.addEventListener("click", function () { overwriteSaveGroupJSON(); });
    }

    var openGroupBtn = document.getElementById("btn-open-group");
    var openGroupInput = document.getElementById("open-group-input");
    if (openGroupBtn && openGroupInput) {
      openGroupBtn.addEventListener("click", function () {
        // Prefer File System Access API (gives us a writable handle for Overwrite Save)
        if (typeof window !== "undefined" && window.showOpenFilePicker) {
          window.showOpenFilePicker({
            types: [{ description: "Group JSON", accept: { "application/json": [".json"] } }]
          }).then(function (handles) {
            var handle = handles[0];
            return handle.getFile().then(function (file) {
              lastFileHandle = handle;
              lastSavedFileName = handle.name;
              openGroupJSON(file);
            });
          }).catch(function (err) {
            if (err && err.name === "AbortError") return;
            // Fall back to file input on error
            openGroupInput.click();
          });
        } else {
          openGroupInput.click();
        }
      });
      openGroupInput.addEventListener("change", function (e) {
        if (e.target.files.length > 0) {
          lastFileHandle = null; // file input does not provide a writable handle
          openGroupJSON(e.target.files[0]);
        }
        openGroupInput.value = "";
      });
    }

    var createLinksBtn = document.getElementById("btn-create-links");
    if (createLinksBtn) {
      createLinksBtn.addEventListener("click", function () {
        if (typeof GroupLinker !== "undefined") GroupLinker.createLinks();
      });
    }

    var reverseLinksBtn = document.getElementById("btn-create-reverse-links");
    if (reverseLinksBtn) {
      reverseLinksBtn.addEventListener("click", function () {
        if (typeof GroupLinker !== "undefined") GroupLinker.createReverseLinks();
      });
    }

    var manageLinkBtn = document.getElementById("btn-manage-link");
    if (manageLinkBtn) {
      manageLinkBtn.addEventListener("click", function () {
        if (typeof DecorationUI !== "undefined") DecorationUI.showManageView();
      });
    }

    var helpBtn = document.getElementById("btn-help");
    var helpDialog = document.getElementById("help-dialog");
    var helpCloseBtn = document.getElementById("help-close");
    if (helpBtn && helpDialog) {
      helpBtn.addEventListener("click", function () { helpDialog.showModal(); });
    }
    if (helpCloseBtn && helpDialog) {
      helpCloseBtn.addEventListener("click", function () { helpDialog.close(); });
    }
  }

  // --- API Dialog ---

  function showApiDialog() {
    var dialog = document.getElementById("api-dialog");
    if (!dialog) return;
    var input = document.getElementById("api-law-id");
    if (input) input.value = "";
    dialog.showModal();
    var cancelBtn = document.getElementById("api-cancel");
    if (cancelBtn) cancelBtn.onclick = function () { dialog.close(); };
    var form = dialog.querySelector("form");
    form.onsubmit = function (e) {
      e.preventDefault();
      var lawId = input ? input.value.trim() : "";
      if (!lawId) return;
      dialog.close();
      fetchFromApi(lawId);
    };
  }

  function fetchFromApi(lawId) {
    showToast("Fetching " + lawId + " ...");
    fetchLawXml(lawId)
      .then(function (res) {
        processXmlText(res, findEmptyPane(), lawId + ".xml");
      })
      .catch(function (err) {
        showToast("API error: " + err.message + ". Download manually from e-Gov.");
      });
  }

  function fetchLawXml(lawId) {
    return fetch(CONFIG.EGOV_API_BASE + lawId)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      });
  }

  // --- File loading ---

  function loadXmlFile(file, paneIndex) {
    if (paneIndex < 0 || paneIndex >= CONFIG.MAX_PANES) paneIndex = CONFIG.MAX_PANES - 1;
    var reader = new FileReader();
    if (file.name && /\.html?$/i.test(file.name)) {
      reader.onload = function (e) { processHtmlFile(e.target.result, paneIndex, file.name); };
    } else {
      reader.onload = function (e) { processXmlText(e.target.result, paneIndex, file.name); };
    }
    reader.readAsText(file);
  }

  function processXmlText(xmlText, paneIndex, fileName, options) {
    options = options || {};
    var parser = new DOMParser();
    var xmlDoc = parser.parseFromString(xmlText, "application/xml");
    var parseError = xmlDoc.querySelector("parsererror");
    if (parseError) { renderError(paneIndex, "XML parse error: " + (fileName || "")); return; }
    var lawEl = XmlParser.extractLawElement(xmlDoc);
    if (!lawEl) { renderError(paneIndex, "Law element not found in: " + (fileName || "")); return; }
    var meta = XmlParser.extractLawMeta(lawEl);
    if (options.filePath) meta.filePath = options.filePath;

    if (meta.lawId) xmlCache[meta.lawId] = xmlText;

    panes[paneIndex] = {
      lawId: meta.lawId, lawName: meta.lawTitle, lawType: meta.lawType,
      xmlDoc: xmlDoc, groupId: null, slot: null
    };

    var group = GroupManager.getSelectedGroup();
    if (group && !options.skipGroupAttach) {
      GroupManager.addToGroup(group.id, meta);
      panes[paneIndex].groupId = group.id;
      panes[paneIndex].slot = GroupManager.slotForLawType(meta.lawType);
      showToast("Loaded into group: " + group.name);
    } else if (group && options.skipGroupAttach) {
      panes[paneIndex].groupId = group.id;
      panes[paneIndex].slot = GroupManager.slotForLawType(meta.lawType);
    }

    renderLaw(paneIndex, xmlDoc, meta);
  }

  function processHtmlFile(htmlText, paneIndex, fileName, options) {
    options = options || {};
    var lawId = "html-" + fileName.replace(/[^a-zA-Z0-9_.-]/g, "_");
    var titleMatch = htmlText.match(/<title[^>]*>([^<]*)<\/title>/i);
    var lawName = (titleMatch && titleMatch[1].trim()) || fileName;

    htmlCache[lawId] = htmlText;

    panes[paneIndex] = {
      lawId: lawId, lawName: lawName, lawType: "Notice",
      xmlDoc: null, groupId: null, slot: null, isHtml: true
    };

    var group = GroupManager.getSelectedGroup();
    if (group && !options.skipGroupAttach) {
      var entry = {
        lawId: lawId, lawName: lawName, lawType: "Notice",
        filePath: options.filePath || fileName, isHtml: true
      };
      GroupManager.setSlot(group.id, "notification", entry);
      panes[paneIndex].groupId = group.id;
      panes[paneIndex].slot = "notification";
      showToast("Loaded into group: " + group.name);
    } else if (group && options.skipGroupAttach) {
      panes[paneIndex].groupId = group.id;
      panes[paneIndex].slot = "notification";
    }

    renderHtml(paneIndex, htmlText, lawName);
  }

  function renderHtml(paneIndex, htmlText, title) {
    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var titleEl = paneEl.querySelector(".pane-title");
    if (titleEl) titleEl.textContent = "[Notice] " + (title || "HTML");
    var contentEl = paneEl.querySelector(".pane-content");
    if (!contentEl) return;
    // Extract body content if full HTML document, otherwise use as-is
    var bodyMatch = htmlText.match(/<body[^>]*>([\s\S]*)<\/body>/i);
    var bodyHtml = bodyMatch ? bodyMatch[1] : htmlText;
    contentEl.innerHTML = '<div class="html-notice-content">' + bodyHtml + '</div>';
    // Apply stored decorations
    var paneState = panes[paneIndex];
    if (paneState && paneState.groupId && typeof DecorationUI !== "undefined") {
      DecorationUI.applyGroupDecorations(paneState.groupId);
    }
    var closeBtn = paneEl.querySelector(".pane-close");
    if (closeBtn) closeBtn.classList.remove("hidden");
  }

  // --- Rendering ---

  function renderLaw(paneIndex, xmlDoc, meta) {
    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var titleEl = paneEl.querySelector(".pane-title");
    if (titleEl) {
      var typeLabel = XmlParser.lawTypeLabel(meta.lawType);
      titleEl.textContent = (typeLabel ? "[" + typeLabel + "] " : "") + (meta.lawTitle || "Unknown");
    }
    var contentEl = paneEl.querySelector(".pane-content");
    if (!contentEl) return;
    contentEl.innerHTML = XmlParser.parseLaw(xmlDoc);
    postProcessContent(contentEl, paneIndex);
    BracketDecorator.attachCollapseHandlers();
    var paneState = panes[paneIndex];
    // Apply group/appdx refs (auto links) if the pane belongs to a group
    if (paneState && paneState.groupId && typeof GroupLinker !== "undefined" && GroupLinker.processPane) {
      var grp = GroupManager.findGroup(paneState.groupId);
      if (grp) {
        if (!paneState.slot && paneState.lawType) {
          paneState.slot = GroupManager.slotForLawType(paneState.lawType);
        }
        GroupLinker.processPane(contentEl, grp, paneState, [], { filterByStorage: true });
      }
    }
    if (paneState && paneState.groupId && typeof DecorationUI !== "undefined") {
      DecorationUI.applyGroupDecorations(paneState.groupId);
    }
    // Persist import links for this law to storage
    if (paneState && paneState.groupId && paneState.lawId) {
      persistImportLinksForPane(paneState.groupId, paneState.lawId, paneIndex);
    }
    var closeBtn = paneEl.querySelector(".pane-close");
    if (closeBtn) closeBtn.classList.remove("hidden");
    // Build article list (目次) for hamburger menu
    buildArticleList(paneIndex);
  }

  /** Build article index dropdown from the pane's rendered content */
  function buildArticleList(paneIndex) {
    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var menuBtn = paneEl.querySelector(".pane-menu");
    var listEl = paneEl.querySelector(".pane-article-list");
    if (!menuBtn || !listEl) return;
    var contentEl = paneEl.querySelector(".pane-content");
    var articles = contentEl ? contentEl.querySelectorAll("article.article") : [];
    if (articles.length === 0) {
      menuBtn.classList.add("hidden");
      listEl.classList.add("hidden");
      return;
    }
    var html = "";
    for (var i = 0; i < articles.length; i++) {
      var art = articles[i];
      var num = art.getAttribute("data-article-num") || "";
      var titleEl = art.querySelector(".article-title");
      var captionEl = art.querySelector(".article-caption");
      var label = (titleEl ? titleEl.textContent : "") || "";
      var caption = captionEl ? captionEl.textContent : "";
      html += '<a class="article-list-item" data-article="' + escapeHtml(num) + '">';
      html += '<span class="article-list-num">' + escapeHtml(label || ("第" + num + "条")) + '</span>';
      if (caption) html += escapeHtml(caption);
      html += '</a>';
    }
    listEl.innerHTML = html;
    listEl.classList.add("hidden");
    menuBtn.classList.remove("hidden");
  }

  /** Persist import (internal) links for a single pane's law to storage */
  function persistImportLinksForPane(groupId, lawId, paneIndex) {
    if (!groupId || !lawId) return;
    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var links = paneEl.querySelectorAll('.ref-link[data-ref-type="internal"]');
    var arr = [];
    for (var j = 0; j < links.length; j++) {
      var el = links[j];
      var context = getRefContext(el);
      arr.push({
        sourceLawId: lawId,
        sourceArticle: context.article || "",
        sourceParagraph: context.paragraph || "",
        text: el.textContent || "",
        targetLawId: lawId,
        targetArticle: el.getAttribute("data-article") || "",
        targetParagraph: el.getAttribute("data-paragraph") || "",
        type: "import"
      });
    }
    var data = DecorationStore.getOrCreateGroup(groupId, "");
    if (!data.importLinks) data.importLinks = {};
    data.importLinks[lawId] = arr;
    DecorationStore.saveGroup(groupId, data);
  }

  /** Extract import links by offscreen-scanning XML text (no pane required) */
  function extractImportLinksFromXmlText(xmlText, lawId) {
    if (!xmlText || !lawId) return [];
    var parser = new DOMParser();
    var xmlDoc = parser.parseFromString(xmlText, "application/xml");
    if (xmlDoc.querySelector("parsererror")) return [];
    var html;
    try { html = XmlParser.parseLaw(xmlDoc); } catch (e) { return []; }
    var tmpDiv = document.createElement("div");
    tmpDiv.innerHTML = html;
    // Apply reference linker to all sentence elements (same as postProcessContent)
    postProcessContent(tmpDiv);
    var links = tmpDiv.querySelectorAll('.ref-link[data-ref-type="internal"]');
    var arr = [];
    for (var j = 0; j < links.length; j++) {
      var el = links[j];
      var context = getRefContext(el);
      arr.push({
        sourceLawId: lawId,
        sourceArticle: context.article || "",
        sourceParagraph: context.paragraph || "",
        text: el.textContent || "",
        targetLawId: lawId,
        targetArticle: el.getAttribute("data-article") || "",
        targetParagraph: el.getAttribute("data-paragraph") || "",
        type: "import"
      });
    }
    return arr;
  }

  /** Persist import links for a lawId using its cached XML (no pane required) */
  function persistImportLinksForLawId(groupId, lawId) {
    if (!groupId || !lawId) return;
    var xmlText = xmlCache[lawId];
    if (!xmlText) return;
    var arr = extractImportLinksFromXmlText(xmlText, lawId);
    var data = DecorationStore.getOrCreateGroup(groupId, "");
    if (!data.importLinks) data.importLinks = {};
    data.importLinks[lawId] = arr;
    DecorationStore.saveGroup(groupId, data);
  }

  /** Sync link data into storage for ALL registered members (storage is single source of truth) */
  function syncAllLinksToStorage() {
    var group = GroupManager.getSelectedGroup();
    if (!group) return;
    // Persist import links for every registered slot member with cached XML (pane-independent)
    var slots = ["law", "enforcementOrder", "enforcementRegulation"];
    for (var s = 0; s < slots.length; s++) {
      var m = group[slots[s]];
      if (!m || !m.lawId) continue;
      if (xmlCache[m.lawId]) persistImportLinksForLawId(group.id, m.lawId);
    }
  }

  /** Get all import links from storage (storage is the single source of truth) */
  function getAllImportLinks() {
    var group = GroupManager.getSelectedGroup();
    if (!group) return {};
    var storage = DecorationStore.loadGroup(group.id);
    return (storage && storage.importLinks) || {};
  }

  /** Collect internal ref-links from DOM (no longer persisted to localStorage) */
  function collectImportLinksFromDOM() {
    var results = {};
    for (var i = 0; i < CONFIG.MANAGE_PANE; i++) {
      if (!panes[i] || !panes[i].lawId) continue;
      var paneEl = document.getElementById("pane-" + i);
      if (!paneEl) continue;
      var links = paneEl.querySelectorAll('.ref-link[data-ref-type="internal"]');
      if (links.length === 0) continue;
      var arr = [];
      for (var j = 0; j < links.length; j++) {
        var el = links[j];
        var context = getRefContext(el);
        arr.push({
          sourceLawId: panes[i].lawId,
          sourceArticle: context.article || "",
          sourceParagraph: context.paragraph || "",
          text: el.textContent || "",
          targetLawId: panes[i].lawId,
          targetArticle: el.getAttribute("data-article") || "",
          targetParagraph: el.getAttribute("data-paragraph") || "",
          type: "import"
        });
      }
      results[panes[i].lawId] = arr;
    }
    return results;
  }

  function postProcessContent(container) {
    var targets = container.querySelectorAll(".sentence, .paragraph-sentence, .item-sentence, .subitem-sentence");
    for (var i = 0; i < targets.length; i++) {
      renderSentenceElement(targets[i]);
    }
  }

  function renderSentenceElement(el) {
    if (!el) return;
    var plainText = el.getAttribute("data-raw-text") || el.textContent;
    if (!plainText || !plainText.trim()) return;
    el.setAttribute("data-raw-text", plainText);
    var context = getRefContext(el);
    var linkedHtml = applyReferenceLinksPreservingAnchors(plainText, context);
    var decoratedHtml = applyBracketsToLinkedHtml(linkedHtml);
    el.innerHTML = decoratedHtml;
  }

  function applyBracketsToLinkedHtml(html) {
    var tokens = tokenizeAnchors(html);
    for (var i = 0; i < tokens.length; i++) {
      if (tokens[i].type === "text") tokens[i].value = decodeHtmlEntities(tokens[i].value);
    }
    return BracketDecorator.decorateTokens(tokens);
  }

  function applyReferenceLinksPreservingAnchors(htmlOrText, context) {
    var tokens = tokenizeAnchors(htmlOrText);
    var result = "";
    for (var i = 0; i < tokens.length; i++) {
      if (tokens[i].type === "text") result += ReferenceLinker.linkify(decodeHtmlEntities(tokens[i].value), context);
      else result += tokens[i].value;
    }
    return result;
  }

  function tokenizeAnchors(html) {
    var source = html || "";
    var parts = [];
    var re = /<a\s[^>]*>.*?<\/a>/g;
    var lastIndex = 0; var m;
    while ((m = re.exec(source)) !== null) {
      if (m.index > lastIndex) parts.push({ type: "text", value: source.substring(lastIndex, m.index) });
      parts.push({ type: "html", value: m[0] });
      lastIndex = m.index + m[0].length;
    }
    if (lastIndex < source.length) parts.push({ type: "text", value: source.substring(lastIndex) });
    return parts;
  }

  function decodeHtmlEntities(html) {
    var txt = document.createElement("textarea");
    txt.innerHTML = html;
    return txt.value;
  }

  function getRefContext(el) {
    var para = el.closest(".paragraph");
    if (para) return { article: para.getAttribute("data-article") || "", paragraph: para.getAttribute("data-paragraph") || "" };
    var article = el.closest(".article");
    if (article) return { article: article.getAttribute("data-article-num") || "", paragraph: "1" };
    return { article: "", paragraph: "" };
  }

  function renderError(paneIndex, message) {
    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var contentEl = paneEl.querySelector(".pane-content");
    if (contentEl) contentEl.innerHTML = '<div class="parse-error">' + escapeHtml(message) + "</div>";
  }

  // --- Pane management ---

  function findEmptyPane() {
    for (var i = 0; i < CONFIG.MANAGE_PANE; i++) { if (!panes[i]) return i; }
    return CONFIG.MANAGE_PANE - 1;
  }

  function findNextPane(cur) {
    var next = cur + 1;
    return next >= CONFIG.MANAGE_PANE ? CONFIG.MANAGE_PANE - 1 : next;
  }

  function clearPane(paneIndex) {
    if (paneIndex === CONFIG.MANAGE_PANE) return; // Never clear the manage pane
    panes[paneIndex] = null;
    compactPanesFrom(paneIndex);
  }

  function compactPanesFrom(startIndex) {
    for (var i = startIndex; i < CONFIG.MANAGE_PANE - 1; i++) {
      panes[i] = panes[i + 1];
      if (panes[i]) renderExistingPane(i, panes[i]);
      else resetPaneElement(i);
    }
    panes[CONFIG.MANAGE_PANE - 1] = null;
    resetPaneElement(CONFIG.MANAGE_PANE - 1);
  }

  function renderExistingPane(paneIndex, paneState) {
    if (!paneState) { resetPaneElement(paneIndex); return; }
    if (paneState.isHtml) {
      var ht = htmlCache[paneState.lawId];
      if (ht) renderHtml(paneIndex, ht, paneState.lawName);
      else resetPaneElement(paneIndex);
      return;
    }
    if (!paneState.xmlDoc) { resetPaneElement(paneIndex); return; }
    renderLaw(paneIndex, paneState.xmlDoc, {
      lawId: paneState.lawId,
      lawTitle: paneState.lawName,
      lawType: paneState.lawType
    });
  }

  function resetPaneElement(paneIndex) {
    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var contentEl = paneEl.querySelector(".pane-content");
    if (contentEl) contentEl.innerHTML = '<div class="pane-empty">Drop XML or select from toolbar</div>';
    var titleEl = paneEl.querySelector(".pane-title");
    if (titleEl) titleEl.textContent = "";
    var closeBtn = paneEl.querySelector(".pane-close");
    if (closeBtn) closeBtn.classList.add("hidden");
  }

  function getPanes() { return panes; }
  function getXmlCache() { return xmlCache; }

  function findPaneByLawId(lawId) {
    for (var i = 0; i < CONFIG.MANAGE_PANE; i++) {
      if (panes[i] && panes[i].lawId === lawId) return i;
    }
    return -1;
  }

  function scrollToArticle(paneIndex, article, paragraph) {
    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var contentEl = paneEl.querySelector(".pane-content");
    if (!contentEl) return;
    var targetId = paragraph ? "article-" + article + "-paragraph-" + paragraph : "article-" + article;
    var target = contentEl.querySelector("#" + CSS.escape(targetId));
    if (!target) target = contentEl.querySelector("#article-" + CSS.escape(article));
    if (target) {
      target.scrollIntoView({ behavior: CONFIG.SCROLL_BEHAVIOR, block: "start" });
      target.classList.add("highlight");
      setTimeout(function () { target.classList.remove("highlight"); }, 2000);
    }
  }

  // --- Pane events ---

  function setupPaneEvents() {
    for (var i = 0; i < CONFIG.MAX_PANES; i++) {
      (function (idx) {
        var paneEl = document.getElementById("pane-" + idx);
        if (!paneEl) return;
        var closeBtn = paneEl.querySelector(".pane-close");
        if (idx === CONFIG.MANAGE_PANE) {
          // Hide close button on manage pane
          if (closeBtn) closeBtn.style.display = "none";
          return;
        }
        if (closeBtn) closeBtn.addEventListener("click", function () { clearPane(idx); });
        // Hamburger menu: toggle article list
        var menuBtn = paneEl.querySelector(".pane-menu");
        var listEl = paneEl.querySelector(".pane-article-list");
        if (menuBtn && listEl) {
          menuBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            // Close any other open lists
            for (var j = 0; j < CONFIG.MAX_PANES; j++) {
              if (j === idx) continue;
              var other = document.getElementById("pane-" + j);
              if (other) {
                var ol = other.querySelector(".pane-article-list");
                if (ol) ol.classList.add("hidden");
              }
            }
            listEl.classList.toggle("hidden");
          });
          listEl.addEventListener("click", function (e) {
            var item = e.target.closest(".article-list-item");
            if (!item) return;
            e.preventDefault();
            e.stopPropagation();
            var artNum = item.getAttribute("data-article") || "";
            if (artNum) scrollToArticle(idx, artNum, "");
            listEl.classList.add("hidden");
          });
        }
      })(i);
    }
    // Close any open article list on outside click
    document.addEventListener("click", function () {
      for (var k = 0; k < CONFIG.MAX_PANES; k++) {
        var p = document.getElementById("pane-" + k);
        if (!p) continue;
        var ll = p.querySelector(".pane-article-list");
        if (ll) ll.classList.add("hidden");
      }
    });
    var container = document.querySelector(".pane-container");
    if (container) container.addEventListener("click", function (e) {
      var link = e.target.closest(".ref-link");
      if (link) { e.preventDefault(); handleRefLinkClick(link); return; }
      var decoLink = e.target.closest(".custom-deco-link");
      if (decoLink) { e.preventDefault(); handleDecoLinkClick(decoLink); return; }
    });
  }

  function handleRefLinkClick(link) {
    var paneEl = link.closest(".pane");
    var cur = parseInt(paneEl.id.replace("pane-", ""), 10);
    var refType = link.getAttribute("data-ref-type");
    if (refType === "internal") handleInternalRef(link, cur);
    else if (refType === "external") handleExternalRef(link, cur);
    else if (refType === "group") handleGroupRef(link, cur);
    else if (refType === "appdx") handleAppdxRef(link, cur);
  }

  function handleInternalRef(link, cur) {
    var article = link.getAttribute("data-article") || "";
    var paragraph = link.getAttribute("data-paragraph") || "";
    var pane = panes[cur];
    if (!pane || !pane.lawId) {
      showToast("Target not found: " + link.textContent);
      return;
    }
    var xmlText = xmlCache[pane.lawId];
    if (!xmlText) {
      showToast("XML not cached for: " + (pane.lawName || pane.lawId));
      return;
    }
    openReferenceInNextPane(cur, xmlText, { lawId: pane.lawId, lawName: pane.lawName || "" }, article, paragraph);
  }

  function handleExternalRef(link, cur) {
    var lawName = link.getAttribute("data-law-name") || "";
    var nextPane = findNextPane(cur);
    showToast(lawName + " - Please select the XML file.");
    var input = document.createElement("input");
    input.type = "file"; input.accept = ".xml";
    input.addEventListener("change", function (e) { if (e.target.files.length > 0) loadXmlFile(e.target.files[0], nextPane); });
    input.click();
  }

  function handleGroupRef(link, cur) {
    var targetSlot = link.getAttribute("data-target-slot") || "";
    var article = link.getAttribute("data-article") || "";
    var paragraph = link.getAttribute("data-paragraph") || "";
    var group = GroupManager.getSelectedGroup();
    if (!group) { showToast("No group selected."); return; }
    var targetMember = group[targetSlot];
    if (!targetMember) { showToast("No " + targetSlot + " registered in group."); return; }

    // Check if target law is already loaded in a pane
    var existingPane = findPaneByLawId(targetMember.lawId);
    if (existingPane >= 0) {
      scrollToArticle(existingPane, article, paragraph);
      return;
    }

    // Not loaded yet — open in an appropriate pane (not the current one)
    var xmlText = xmlCache[targetMember.lawId];
    if (xmlText) {
      var targetPane = findNextPane(cur);
      if (targetPane === cur) targetPane = cur > 0 ? cur - 1 : 0;
      processXmlText(xmlText, targetPane, targetMember.lawName || "", { skipGroupAttach: true });
      panes[targetPane].groupId = group.id;
      panes[targetPane].slot = targetSlot;
      setTimeout(function () { scrollToArticle(targetPane, article, paragraph); }, 80);
    } else {
      showToast(targetMember.lawName + " - Select the XML file to display.");
      var fileIn = document.createElement("input");
      fileIn.type = "file"; fileIn.accept = ".xml";
      fileIn.addEventListener("change", function (e) {
        if (e.target.files.length > 0) {
          var reader = new FileReader();
          reader.onload = function (ev) {
            openReferenceInNextPane(cur, ev.target.result, targetMember, article, paragraph);
          };
          reader.readAsText(e.target.files[0]);
        }
      });
      fileIn.click();
    }
  }

  function handleAppdxRef(link, cur) {
    var targetSlot = link.getAttribute("data-target-slot") || "";
    var appdxId = link.getAttribute("data-appdx") || "";

    var xmlText;
    var lawName = "";

    if (targetSlot === "self") {
      var pane = panes[cur];
      if (!pane || !pane.lawId) { showToast("Target not found."); return; }
      xmlText = xmlCache[pane.lawId];
      lawName = pane.lawName || "";
    } else {
      var group = GroupManager.getSelectedGroup();
      if (!group) { showToast("No group selected."); return; }
      var targetMember = group[targetSlot];
      if (!targetMember) { showToast("No " + targetSlot + " registered in group."); return; }
      xmlText = xmlCache[targetMember.lawId];
      lawName = targetMember.lawName || "";
    }

    if (!xmlText) {
      showToast("XML not loaded for target law.");
      return;
    }

    // Always open in a new pane (not jump)
    var targetPane = findNextPane(cur);
    if (targetPane === cur) targetPane = cur > 0 ? cur - 1 : 0;
    processXmlText(xmlText, targetPane, lawName, { skipGroupAttach: true });
    if (targetSlot !== "self") {
      var grp = GroupManager.getSelectedGroup();
      if (grp) {
        panes[targetPane].groupId = grp.id;
        panes[targetPane].slot = targetSlot;
      }
    }
    setTimeout(function () { scrollToAppdx(targetPane, appdxId); }, 80);
  }

  function scrollToAppdx(paneIndex, appdxId) {
    var paneEl = document.getElementById("pane-" + paneIndex);
    if (!paneEl) return;
    var contentEl = paneEl.querySelector(".pane-content");
    if (!contentEl) return;

    // Try exact match first
    var target = contentEl.querySelector("#" + CSS.escape("appdx-" + appdxId));
    if (!target) {
      // Try prefix/partial match against AppdxTable section IDs
      var sections = contentEl.querySelectorAll(".appdx-table[id]");
      for (var i = 0; i < sections.length; i++) {
        var sectionTitle = sections[i].id.replace(/^appdx-/, "");
        if (appdxId.indexOf(sectionTitle) === 0 || sectionTitle.indexOf(appdxId) === 0) {
          target = sections[i];
          break;
        }
      }
    }

    if (target) {
      target.scrollIntoView({ behavior: CONFIG.SCROLL_BEHAVIOR, block: "start" });
      target.classList.add("highlight");
      setTimeout(function () { target.classList.remove("highlight"); }, 2000);
    }
  }

  function handleDecoLinkClick(decoLink) {
    var targetLawId = decoLink.getAttribute("data-target-law-id") || "";
    var targetArticle = decoLink.getAttribute("data-target-article") || "";
    var targetParagraph = decoLink.getAttribute("data-target-paragraph") || "";
    var paneEl = decoLink.closest(".pane");
    var cur = parseInt(paneEl.id.replace("pane-", ""), 10);

    // HTML target (notification): display HTML in next pane
    if (htmlCache[targetLawId]) {
      var nextPane = findNextPane(cur);
      processHtmlFile(htmlCache[targetLawId], nextPane, targetLawId, { skipGroupAttach: true });
      return;
    }
    var xmlText = xmlCache[targetLawId];
    if (xmlText) {
      openReferenceInNextPane(cur, xmlText, { lawId: targetLawId, lawName: "" }, targetArticle, targetParagraph);
    } else {
      showToast("File not loaded for the target.");
    }
  }

  // --- Sidebar member click ---

  function handleMemberClick(groupId, slotKey, data) {
    if (!data || !data.lawId) return;
    var targetPane = findPaneByLawId(data.lawId);
    if (targetPane < 0) targetPane = findEmptyPane();

    // Check HTML cache first
    if (data.isHtml || htmlCache[data.lawId]) {
      var ht = htmlCache[data.lawId];
      if (ht) {
        processHtmlFile(ht, targetPane, data.lawName || data.lawId, { skipGroupAttach: true });
      } else {
        showToast((data.lawName || data.lawId) + " - Select the HTML file to display.");
        var input = document.createElement("input");
        input.type = "file"; input.accept = ".html,.htm";
        input.addEventListener("change", function (e) {
          if (e.target.files.length > 0) loadXmlFile(e.target.files[0], targetPane);
        });
        input.click();
      }
      return;
    }

    var xmlText = xmlCache[data.lawId];
    if (xmlText) {
      processXmlText(xmlText, targetPane, data.lawName, { skipGroupAttach: true });
    } else {
      showToast((data.lawName || data.lawId) + " - Select the file to display.");
      var input = document.createElement("input");
      input.type = "file"; input.accept = ".xml,.html,.htm";
      input.addEventListener("change", function (e) {
        if (e.target.files.length > 0) loadXmlFile(e.target.files[0], targetPane);
      });
      input.click();
    }
  }

  function handleGroupSelect(group) {
    var indicator = document.getElementById("selected-group-indicator");
    if (indicator) indicator.textContent = "Selected Group: " + (group ? group.name : "None");
    // Refresh the Manage Link pane
    if (typeof DecorationUI !== "undefined") DecorationUI.showManageView();
  }

  function openReferenceInNextPane(currentPaneIndex, xmlText, meta, article, paragraph) {
    if (!xmlText) return;
    var nextPane = findNextPane(currentPaneIndex);
    processXmlText(xmlText, nextPane, meta && meta.lawName ? meta.lawName : "", { skipGroupAttach: true });
    setTimeout(function () { scrollToArticle(nextPane, article, paragraph); }, 80);
  }

  function openMemberInNextPane(data) {
    if (!data || !data.lawId) {
      showToast("No law ID registered for this slot.");
      return;
    }

    // Check HTML cache first
    if (data.isHtml || htmlCache[data.lawId]) {
      var ht = htmlCache[data.lawId];
      if (ht) {
        var targetPane = findEmptyPane();
        processHtmlFile(ht, targetPane, data.lawName || data.lawId, { skipGroupAttach: true });
      } else {
        showToast((data.lawName || data.lawId) + " - Select the HTML file.");
        var input = document.createElement("input");
        input.type = "file"; input.accept = ".html,.htm";
        input.addEventListener("change", function (e) {
          if (e.target.files.length > 0) loadXmlFile(e.target.files[0], findEmptyPane());
        });
        input.click();
      }
      return;
    }

    var xmlText = xmlCache[data.lawId];
    if (xmlText) {
      var targetPane = findEmptyPane();
      processXmlText(xmlText, targetPane, data.lawName || "", { skipGroupAttach: true });
    } else {
      showToast((data.lawName || data.lawId) + " - Select the file.");
      var input = document.createElement("input");
      input.type = "file"; input.accept = ".xml,.html,.htm";
      input.addEventListener("change", function (e) {
        if (e.target.files.length > 0) loadXmlFile(e.target.files[0], findEmptyPane());
      });
      input.click();
    }
  }

  // --- Drag and drop ---

  function setupDragAndDrop() {
    for (var i = 0; i < CONFIG.MANAGE_PANE; i++) {
      (function (idx) {
        var paneEl = document.getElementById("pane-" + idx);
        if (!paneEl) return;
        var contentEl = paneEl.querySelector(".pane-content");
        contentEl.addEventListener("dragover", function (e) { e.preventDefault(); contentEl.classList.add("drag-over"); });
        contentEl.addEventListener("dragleave", function () { contentEl.classList.remove("drag-over"); });
        contentEl.addEventListener("drop", function (e) {
          e.preventDefault(); contentEl.classList.remove("drag-over");
          if (e.dataTransfer.files.length > 0) loadXmlFile(e.dataTransfer.files[0], idx);
        });
      })(i);
    }
  }


  // --- Slot XML Browse ---

  function browseXmlForSlot(groupId, slotKey) {
    browseXmlWithPicker(groupId, slotKey);
  }

  function browseXmlForNotification(groupId, notifId) {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = ".xml,.html,.htm";
    input.addEventListener("change", function (e) {
      if (e.target.files.length === 0) return;
      var file = e.target.files[0];
      var reader = new FileReader();
      reader.onload = function (ev) {
        var text = ev.target.result;
        var group = GroupManager.findGroup(groupId);
        var basePath = (group && group.xmlBasePath) ? group.xmlBasePath : "";
        var filePath = basePath + file.name;

        if (/\.html?$/i.test(file.name)) {
          var lawId = "html-" + file.name.replace(/[^a-zA-Z0-9_.-]/g, "_");
          var titleMatch = text.match(/<title[^>]*>([^<]*)<\/title>/i);
          var lawName = (titleMatch && titleMatch[1].trim()) || file.name;
          htmlCache[lawId] = text;
          var entry = { lawId: lawId, lawName: lawName, lawType: "Notice", filePath: filePath, isHtml: true };
          GroupManager.updateNotification(groupId, notifId, entry);
          showToast("Updated: " + lawName);
        } else {
          var parser = new DOMParser();
          var xmlDoc = parser.parseFromString(text, "application/xml");
          var parseError = xmlDoc.querySelector("parsererror");
          if (parseError) { showToast("XML parse error."); return; }
          var lawEl = XmlParser.extractLawElement(xmlDoc);
          if (!lawEl) { showToast("Law element not found."); return; }
          var meta = XmlParser.extractLawMeta(lawEl);
          if (meta.lawId) xmlCache[meta.lawId] = text;
          var entry = {
            lawId: meta.lawId || "", lawName: meta.lawTitle || meta.lawName || "",
            lawType: meta.lawType || "", filePath: filePath
          };
          GroupManager.updateNotification(groupId, notifId, entry);
          showToast("Updated: " + (entry.lawName || meta.lawId));
        }
      };
      reader.readAsText(file);
    });
    input.click();
  }

  function browseXmlWithPicker(groupId, slotKey) {
    var acceptTypes = (slotKey === "notification") ? ".xml,.html,.htm" : ".xml";
    var input = document.createElement("input");
    input.type = "file";
    input.accept = acceptTypes;
    input.addEventListener("change", function (e) {
      if (e.target.files.length === 0) return;
      var file = e.target.files[0];
      var reader = new FileReader();
      reader.onload = function (ev) {
        var text = ev.target.result;

        if (/\.html?$/i.test(file.name)) {
          var targetPane = findEmptyPane();
          processHtmlFile(text, targetPane, file.name, { filePath: file.name });
          return;
        }

        var parser = new DOMParser();
        var xmlDoc = parser.parseFromString(text, "application/xml");
        var parseError = xmlDoc.querySelector("parsererror");
        if (parseError) { showToast("XML parse error."); return; }
        var lawEl = XmlParser.extractLawElement(xmlDoc);
        if (!lawEl) { showToast("Law element not found."); return; }
        var meta = XmlParser.extractLawMeta(lawEl);
        if (meta.lawId) xmlCache[meta.lawId] = text;
        var group = GroupManager.findGroup(groupId);
        var basePath = (group && group.xmlBasePath) ? group.xmlBasePath : "";
        var filePath = basePath + file.name;
        var entry = {
          lawId: meta.lawId || "", lawName: meta.lawTitle || meta.lawName || "",
          lawType: meta.lawType || "", filePath: filePath
        };
        GroupManager.setSlot(groupId, slotKey, entry);
        var targetPane = findEmptyPane();
        processXmlText(text, targetPane, entry.lawName || file.name, { skipGroupAttach: true });
        showToast("Registered: " + (entry.lawName || meta.lawId));
      };
      reader.readAsText(file);
    });
    input.click();
  }


  // --- Group Save/Open ---

  function buildExportDeco(group) {
    // Ensure storage is populated for all registered members before export
    syncAllLinksToStorage();
    var decoData = DecorationStore.loadGroup(group.id);
    return decoData || DecorationStore.createGroupEmpty(group.id, group.name);
  }

  function buildExportJsonString(group) {
    var exportDeco = buildExportDeco(group);
    var exportData = {
      formatVersion: "1.0",
      savedAt: new Date().toISOString(),
      group: {
        name: group.name,
        xmlBasePath: group.xmlBasePath || "",
        law: group.law,
        enforcementOrder: group.enforcementOrder,
        enforcementRegulation: group.enforcementRegulation,
        notifications: group.notifications || []
      },
      decoData: exportDeco
    };
    var autoCount = (exportDeco.autoLinks && exportDeco.autoLinks.links) ? exportDeco.autoLinks.links.length : 0;
    var importCount = 0;
    if (exportDeco.importLinks) {
      for (var ilk in exportDeco.importLinks) {
        if (Object.prototype.hasOwnProperty.call(exportDeco.importLinks, ilk)) importCount += exportDeco.importLinks[ilk].length;
      }
    }
    return {
      json: JSON.stringify(exportData, null, 2),
      autoCount: autoCount,
      importCount: importCount
    };
  }

  function downloadJson(jsonString, fileName) {
    var blob = new Blob([jsonString], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  function saveGroupJSON() {
    var group = GroupManager.getSelectedGroup();
    if (!group) { showToast("Select a group first."); return; }
    var out = buildExportJsonString(group);
    var suggestedName = (group.name || "group") + ".json";

    // Prefer File System Access API (true file write, enables overwrite later)
    if (typeof window !== "undefined" && window.showSaveFilePicker) {
      window.showSaveFilePicker({
        suggestedName: suggestedName,
        types: [{ description: "Group JSON", accept: { "application/json": [".json"] } }]
      }).then(function (handle) {
        return handle.createWritable().then(function (writable) {
          return writable.write(out.json).then(function () {
            return writable.close();
          });
        }).then(function () {
          lastFileHandle = handle;
          lastSavedFileName = handle.name;
          showToast("Saved: " + handle.name + " (auto:" + out.autoCount + " import:" + out.importCount + ")");
        });
      }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        showToast("Save error: " + (err && err.message ? err.message : err));
      });
      return;
    }

    // Fallback: browser download (cannot overwrite existing file)
    downloadJson(out.json, suggestedName);
    lastSavedFileName = suggestedName;
    showToast("Saved: " + group.name + " (auto:" + out.autoCount + " import:" + out.importCount + ")");
  }

  function overwriteSaveGroupJSON() {
    var group = GroupManager.getSelectedGroup();
    if (!group) { showToast("Select a group first."); return; }
    var out = buildExportJsonString(group);

    // Use stored file handle for true overwrite
    if (lastFileHandle && lastFileHandle.createWritable) {
      var doWrite = function () {
        return lastFileHandle.createWritable().then(function (writable) {
          return writable.write(out.json).then(function () { return writable.close(); });
        }).then(function () {
          showToast("Overwrote: " + lastFileHandle.name + " (auto:" + out.autoCount + " import:" + out.importCount + ")");
        });
      };
      // Permission check (some browsers require re-prompt)
      if (lastFileHandle.queryPermission) {
        lastFileHandle.queryPermission({ mode: "readwrite" }).then(function (perm) {
          if (perm === "granted") return doWrite();
          if (lastFileHandle.requestPermission) {
            return lastFileHandle.requestPermission({ mode: "readwrite" }).then(function (p) {
              if (p === "granted") return doWrite();
              showToast("Write permission denied.");
            });
          }
          showToast("Write permission not granted.");
        }).catch(function (err) { showToast("Overwrite error: " + (err && err.message ? err.message : err)); });
      } else {
        doWrite().catch(function (err) { showToast("Overwrite error: " + (err && err.message ? err.message : err)); });
      }
      return;
    }

    // No handle available (fallback browser or no Save/Open yet) - fall back to Save Group
    showToast("No opened file to overwrite — saving as new file.");
    saveGroupJSON();
  }

  function openGroupJSON(file) {
    var reader = new FileReader();
    reader.onload = function (ev) {
      try {
        var data = JSON.parse(ev.target.result);
        if (!data.group || !data.group.name) {
          showToast("Invalid group JSON file.");
          return;
        }
        var newGroup = GroupManager.createGroup(data.group.name);
        if (data.group.xmlBasePath) {
          newGroup.xmlBasePath = data.group.xmlBasePath;
        }
        if (data.group.law) GroupManager.setSlot(newGroup.id, "law", data.group.law);
        if (data.group.enforcementOrder) GroupManager.setSlot(newGroup.id, "enforcementOrder", data.group.enforcementOrder);
        if (data.group.enforcementRegulation) GroupManager.setSlot(newGroup.id, "enforcementRegulation", data.group.enforcementRegulation);
        if (data.group.notifications) {
          for (var i = 0; i < data.group.notifications.length; i++) {
            GroupManager.setSlot(newGroup.id, "notification", data.group.notifications[i]);
          }
        }
        if (data.decoData) {
          data.decoData.groupId = newGroup.id;
          DecorationStore.saveGroup(newGroup.id, data.decoData);
        }
        // Refresh the Manage Link pane now that storage has the imported link data
        // (initial showManageView from createGroup ran before decoData was saved)
        if (typeof DecorationUI !== "undefined") DecorationUI.showManageView();
        lastSavedFileName = file.name;
        showToast("グループを読み込みました: " + data.group.name + " — 各スロットの「参照」から法令XMLを登録してください。");
        // Show the red open-group notice (auto-hides on next button click)
        var notices = document.querySelectorAll(".group-open-notice");
        for (var ni = 0; ni < notices.length; ni++) notices[ni].classList.add("visible");
      } catch (err) {
        showToast("Error reading JSON: " + err.message);
      }
    };
    reader.onerror = function () { showToast("File read error."); };
    reader.readAsText(file);
  }

  // --- Utilities ---

  function showToast(message) {
    var existing = document.querySelector(".toast");
    if (existing) existing.remove();
    var toast = document.createElement("div");
    toast.className = "toast"; toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(function () { toast.classList.add("show"); });
    setTimeout(function () { toast.classList.remove("show"); setTimeout(function () { toast.remove(); }, 300); }, 3000);
  }

  function escapeHtml(str) {
    if (!str) return "";
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  return {
    init: init, showToast: showToast, loadXmlFile: loadXmlFile, clearPane: clearPane,
    processXmlText: processXmlText, processHtmlFile: processHtmlFile,
    renderLaw: renderLaw, renderHtml: renderHtml, getPanes: getPanes,
    getXmlCache: getXmlCache, getHtmlCache: function () { return htmlCache; },
    findEmptyPane: findEmptyPane, findNextPane: findNextPane,
    findPaneByLawId: findPaneByLawId, scrollToArticle: scrollToArticle,
    postProcessContent: postProcessContent, applyBracketsToLinkedHtml: applyBracketsToLinkedHtml,
    applyReferenceLinksPreservingAnchors: applyReferenceLinksPreservingAnchors,
    getRefContext: getRefContext, renderSentenceElement: renderSentenceElement,
    openMemberInNextPane: openMemberInNextPane, collectImportLinksFromDOM: collectImportLinksFromDOM,
    getAllImportLinks: getAllImportLinks, syncAllLinksToStorage: syncAllLinksToStorage,
    browseXmlForSlot: browseXmlForSlot, browseXmlForNotification: browseXmlForNotification
  };
})();

document.addEventListener("DOMContentLoaded", function () { App.init(); });

/* --- Hide the open-group notice on any button click (bubble phase; runs after openGroupJSON has set it visible) --- */
document.addEventListener("click", function (e) {
  if (!e.target.closest) return;
  if (!e.target.closest("button")) return;
  var notices = document.querySelectorAll(".group-open-notice.visible");
  for (var i = 0; i < notices.length; i++) notices[i].classList.remove("visible");
});

/* --- Link Manage Tooltip: hover a link to show "リンクの管理" button that jumps to the matching row in the manage pane --- */
(function () {
  var MANAGE_PANE_ID = "pane-3";
  var tooltip = null;
  var currentLink = null;
  var hideTimer = null;

  function ensureTooltip() {
    if (tooltip) return tooltip;
    tooltip = document.createElement("button");
    tooltip.type = "button";
    tooltip.className = "link-manage-tooltip";
    tooltip.textContent = "リンクの管理";
    tooltip.addEventListener("mouseenter", function () {
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    });
    tooltip.addEventListener("mouseleave", scheduleHide);
    tooltip.addEventListener("mousedown", function (e) { e.preventDefault(); });
    tooltip.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (currentLink) jumpToManageRow(currentLink);
      hideTooltip();
    });
    document.body.appendChild(tooltip);
    return tooltip;
  }

  function showTooltip(link) {
    var t = ensureTooltip();
    currentLink = link;
    var rect = link.getBoundingClientRect();
    var top = window.scrollY + rect.top - 28;
    var left = window.scrollX + rect.left;
    if (top < window.scrollY + 4) top = window.scrollY + rect.bottom + 6;
    t.style.top = top + "px";
    t.style.left = left + "px";
    t.style.display = "inline-block";
  }

  function scheduleHide() {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(hideTooltip, 250);
  }

  function hideTooltip() {
    if (tooltip) tooltip.style.display = "none";
    currentLink = null;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  }

  function isTargetLink(el) {
    return el && (el.classList.contains("ref-link") || el.classList.contains("custom-deco-link"));
  }

  document.addEventListener("mouseover", function (e) {
    var link = e.target.closest && e.target.closest(".ref-link, .custom-deco-link");
    if (!link) return;
    // Skip links inside the manage pane itself
    if (link.closest("#" + MANAGE_PANE_ID)) return;
    if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
    showTooltip(link);
  });

  document.addEventListener("mouseout", function (e) {
    var link = e.target.closest && e.target.closest(".ref-link, .custom-deco-link");
    if (!link) return;
    var to = e.relatedTarget;
    if (to && (to === tooltip || (tooltip && tooltip.contains(to)) || link.contains(to))) return;
    scheduleHide();
  });

  function getPaneLawId(el) {
    var paneEl = el.closest(".pane");
    if (!paneEl) return "";
    var idMatch = (paneEl.id || "").match(/pane-(\d+)/);
    if (!idMatch) return "";
    var idx = parseInt(idMatch[1], 10);
    var panes = (typeof App !== "undefined" && App.getPanes) ? App.getPanes() : [];
    return (panes[idx] && panes[idx].lawId) || "";
  }

  function getContext(el) {
    if (typeof App !== "undefined" && App.getRefContext) return App.getRefContext(el);
    return { article: "", paragraph: "" };
  }

  function findManageRow(link) {
    var manageEl = document.getElementById(MANAGE_PANE_ID);
    if (!manageEl) return null;
    var table = manageEl.querySelector(".deco-manage-table");
    if (!table) return null;

    var sourceLawId = getPaneLawId(link);
    var ctx = getContext(link);
    var text = (link.textContent || "").trim();

    if (link.classList.contains("custom-deco-link")) {
      // Reverse auto link (Auto_R) is rendered as custom-deco-link but registered as auto row.
      if (link.getAttribute("data-reverse") === "1") {
        var rowsR = table.querySelectorAll('tr[data-type="auto"]');
        for (var ri = 0; ri < rowsR.length; ri++) {
          var rr = rowsR[ri];
          if (rr.getAttribute("data-source-law") !== sourceLawId) continue;
          if ((rr.getAttribute("data-source-article") || "") !== (ctx.article || "")) continue;
          if ((rr.getAttribute("data-source-paragraph") || "") !== (ctx.paragraph || "")) continue;
          if ((rr.getAttribute("data-text") || "") !== text) continue;
          return rr;
        }
        return null;
      }
      var location = "article-" + (ctx.article || "") + "-paragraph-" + (ctx.paragraph || "");
      var sel = 'tr[data-type="custom"]'
        + '[data-source-law="' + cssEscape(sourceLawId) + '"]'
        + '[data-location="' + cssEscape(location) + '"]'
        + '[data-word="' + cssEscape(text) + '"]';
      return table.querySelector(sel);
    }

    var refType = link.getAttribute("data-ref-type");
    if (refType === "group" || refType === "appdx") {
      var rows = table.querySelectorAll('tr[data-type="auto"]');
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r.getAttribute("data-source-law") !== sourceLawId) continue;
        if ((r.getAttribute("data-source-article") || "") !== (ctx.article || "")) continue;
        if ((r.getAttribute("data-source-paragraph") || "") !== (ctx.paragraph || "")) continue;
        if ((r.getAttribute("data-text") || "") !== text) continue;
        return r;
      }
      return null;
    }

    if (refType === "internal") {
      var rows2 = table.querySelectorAll('tr[data-type="import"]');
      for (var j = 0; j < rows2.length; j++) {
        var r2 = rows2[j];
        if (r2.getAttribute("data-import-law") !== sourceLawId) continue;
        if ((r2.getAttribute("data-source-article") || "") !== (ctx.article || "")) continue;
        if ((r2.getAttribute("data-text") || "") !== text) continue;
        return r2;
      }
      return null;
    }

    return null;
  }

  function cssEscape(s) {
    s = s == null ? "" : String(s);
    if (window.CSS && CSS.escape) return CSS.escape(s);
    return s.replace(/(["\\])/g, "\\$1");
  }

  function jumpToManageRow(link) {
    if (typeof DecorationUI !== "undefined" && DecorationUI.showManageView) {
      DecorationUI.showManageView();
    }
    // showManageView rebuilds DOM synchronously, so we can locate the row immediately
    var row = findManageRow(link);
    if (!row) {
      if (typeof App !== "undefined" && App.showToast) App.showToast("対応する管理行が見つかりません。");
      return;
    }
    row.scrollIntoView({ behavior: "smooth", block: "center" });
    row.classList.remove("row-flash");
    void row.offsetWidth;
    row.classList.add("row-flash");
  }

  // Reposition / hide on scroll-resize
  window.addEventListener("scroll", hideTooltip, true);
  window.addEventListener("resize", hideTooltip);
})();

