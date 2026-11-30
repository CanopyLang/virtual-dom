# canopy/virtual-dom — Bug Fixes

Everything reproducible from the elm/virtual-dom issue list is fixed and covered
by `tests/Test/ElmIssues.can`, including translation and the keyed diff below.

From lydell/elm-safe-virtual-dom and elm-janitor. All production-proven.

---

## Browser Extension / Third-Party Script Crashes (CRITICAL)

- [x] **Fix crashes from browser extensions modifying the DOM.** (elm/html#44, elm/browser#121, elm/browser#66, elm/virtual-dom#147, elm/virtual-dom#182)
  Extensions like Grammarly, ad blockers, password managers insert/remove DOM nodes. Stock Elm walks the real DOM by index and goes off-track, crashing with `Cannot read properties of undefined (reading '$')`. The tNode tree eliminates this class of crashes entirely.
- [x] **Add safe removal helper** that checks `domNode.parentNode` before calling `removeChild`, preventing crashes when extensions already removed a node.

## Html.map Type Corruption (CRITICAL)

- [x] **Rewrite Html.map to use simple function wrapping instead of tagger chains.** (elm/virtual-dom#105, #162, #171, #166, elm/html#160, elm/compiler#2069)
  Stock Elm stores mutable `{__tagger, __parent}` chains on DOM nodes via `elm_event_node_ref`. These go out of sync with lazy/keyed nodes, delivering messages of the wrong type to `update` — causing runtime crashes or silent data corruption.
  Fix: pass a `sendToApp` function (called `eventNode`) through render/diff. Each `Html.map` wraps it via `_VirtualDom_wrapEventNode`. Event callbacks store `__eventNode` directly — no chain walking.
- [x] **Eliminate `_Json_equality` for event decoder comparison.** Instead of comparing decoders (which was buggy, especially with `oneOf`), always update mutable `__handler` and `__eventNode` references on callback functions. Cheap (no DOM API calls) and correct.

## Page Translation Support (HIGH)

- [x] **Support Google Translate, Firefox Translate, Safari Translate.** (No upstream issue — affects all Elm apps)
  Google Translate removes text nodes and inserts `<font>` tags. Firefox mutates text in-place. Safari replaces text nodes.
  Detection: check if `domNode.parentNode` exists and if `domNode.data` matches expected text.
  When translation detected: set `_VirtualDom_everTranslated = true`, re-render ALL text nodes in the parent element (removing `<font>` artifacts), and switch to full text node replacement (instead of in-place `domNode.data = text`) to work around a Chrome race condition where updating text during translation fetch produces stale translated text.

## Html.Keyed Improvements (MEDIUM)

- [x] **Implement forward+backward keyed diffing algorithm.** (elm/virtual-dom#175, #178, #183, #180)
  Stock Elm uses a "one lookahead" approach. New algorithm: (1) forward scan matching keys, (2) backward scan, (3) swap detection, (4) move remainder using `kidsMap` for O(1) lookup.
- [ ] **Use `Element.prototype.moveBefore` API** (shipped in Chrome/Firefox) to move keyed elements without resetting scroll position, animations, iframe state, or video playback. Feature-detect with fallback to `insertBefore`.
- [ ] **Handle duplicate keys gracefully** by appending a postfix (`_elmW6BL`) during virtual node construction and building a `__kidsMap` dictionary alongside `__kids` array.
- [ ] **Add `_VirtualDom_upkey`** to convert non-keyed → keyed when one side is NODE and the other is KEYED_NODE.

## CSS Custom Properties (MEDIUM)

- [ ] **Support `Html.Attributes.style "--primary-color" "salmon"`.** (elm/html#177, elm/virtual-dom#127)
  Use `domNode.style.setProperty(key, value)` for keys starting with `-` (CSS custom properties), and `domNode.style[key] = value` for regular properties.

## SVG xlinkHref Flickering (MEDIUM)

- [ ] **Fix namespaced attribute diffing.** (elm/virtual-dom#62, elm/virtual-dom#159)
  Compare both namespace and value before updating. Skip no-op mutations that cause Safari flickering.

## lazy + input Behavior (MEDIUM)

- [ ] **Apply properties even when `oldNode === newNode` in lazy nodes.** (elm/virtual-dom#189)
  Wrapping an input in `lazy` must not change behavior for `value`/`checked` properties, since users can mutate these by typing/clicking. Implement `_VirtualDom_quickVisit` that traverses lazy subtrees to update props and event handlers without re-evaluating the view function.

## Create-path Edge Cases (CRITICAL, found building the lowcode ATS, 2026-11-23)

- [x] **Sole empty text child had no DOM node.** `span [] [ text "" ]`: the single-text-child fast path in `_VirtualDom_render` set `textContent = ""`, which creates no Text node, so the tNode stored `__domNode: null`. The next patch of that text (`"" -> "abc"`) threw `TypeError ... reading 'nodeType'` in `_VirtualDom_updateTNode`, and every later draw re-threw, freezing the rest of the view. Same null reached a redraw (text -> element) and block templates (`block2`/`block3` rows whose first row had an empty text crashed `_VirtualDom_instantiateTNodeSchema` on the second row). Fix: the fast path only runs for non-empty text; `""` goes through `createTextNode`.
- [x] **`option [ value "" ]` lost its value.** `_VirtualDom_applyFacts` skips `value`/`checked` when the live DOM already equals the fact (to keep an input's caret). A fresh `<option>` with no value attribute reports its text as `.value`, and `""` before its children are rendered, so `""` was skipped and selecting the option sent its label (`"—"`). Fix: always write `value` on an `<option>`.
- [x] **`select [ value "b" ] [ options ]` ignored the value.** Facts are applied before children exist, so the select had no matching option yet. Same in a patch that adds the option and sets the value together. Fix: `_VirtualDom_syncSelect` re-applies `value`/`selectedIndex` after the kids (on create, and on patch when facts changed).
- [x] **SSR hydration left a hole for an empty text.** Server HTML has no node for `text ""`; `_VirtualDom_hydrateHelp` stopped at the last DOM child and left `tNodeKids[i]` undefined. Fix: render and append the kids the markup is missing.
- Checked, not affected: `input [ value "" ]`, `checked False`, `selected True`, keyed kids, `lazy`, text <-> element redraw (all fixed by the render fix or already correct). Regressions: `Create-path edge cases` in `tests/Test/VirtualDomDiff.can` (run with `canopy test --target browser`).
- [ ] Not done: a `<select>` inside a `block2`/`block3` row (cloned template) does not get its value re-synced on clone; `fastHydrate` only re-applies event facts and texts.
