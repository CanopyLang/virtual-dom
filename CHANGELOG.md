# Changelog

## Unreleased

The public API is unchanged. Apps pick this up on their next `canopy make`
(the cache entries `~/.canopy/packages/canopy/virtual-dom/1.0.5` and `1.0.6`
are symlinks to this checkout).

### Fixed

- All elm/virtual-dom issues that could be reproduced: 83 regression tests in
  `tests/Test/ElmIssues.can`, of which the previous code failed 56. Among them:
  messages of the wrong type under `Html.map` and `lazy`, keyed lists with
  duplicate keys, extensions and translators that change the DOM, `checked` and
  radio groups, removed properties, namespaced attributes with the same name,
  names on `Object.prototype`, `template` content, and `javascript:`, `srcdoc`
  and `outerHTML` injection.
- A node with a new key is always a new element; the previous code reused the
  element of another key, with its focus, scroll position and animations.

### Changed

- Events are attached directly instead of delegated to the document, so
  `stopPropagation` and the order of capturing and bubbling are as in the DOM.
- Keyed lists: common prefix and suffix, then a longest increasing subsequence,
  so the fewest nodes are moved.
- The server markup no longer needs `data-canopy` markers to hydrate.

### Fixed earlier

- `Browser.document` and `Browser.application` threw
  `ReferenceError: _VirtualDom_node is not defined` on their first draw in the
  ESM build, so nothing rendered. canopy/browser builds the `<body>` vnode with
  `_VirtualDom_node`; the classic bundle defines that name for every
  `@name` function of `VirtualDomFFI`, the ESM build only shares top-level
  `_VirtualDom_*` declarations. `virtual-dom.js` now declares
  `var _VirtualDom_node = node;`, which both builds share.
- `span [] [ text "" ]` rendered no Text node (the single-text-child fast
  path used `textContent = ""`). Patching that text later threw a
  `TypeError` and stopped the app from redrawing. The same missing node broke
  a text -> element redraw and `block2`/`block3` rows whose first row had an
  empty text. Empty text now always gets a real (empty) Text node.
- `option [ value "" ] [ text "—" ]` rendered without a `value`, so choosing
  it reported `"—"`. An option's `value` is now always written.
- `select [ value "b" ] [ ... ]` now selects `"b"` on first render, and when a
  patch adds the option and sets the value together; the value is re-applied
  after the options are in place.
- SSR hydration (`hydrate`) renders kids missing from the server markup (such
  as an empty text) instead of leaving a hole that crashed the first patch.

## 1.0.6

The public API is unchanged. Applications that pin `1.0.5` exactly keep the
old sanitizers until they move their pin to `1.0.6`.

### Changed: URI sanitizer policy

The sanitizers no longer depend on `location` or the `URL` API. They read the
scheme the way a browser does: leading C0 controls and spaces are dropped,
and tabs and newlines anywhere are ignored, so `"\tjava\tSCRIPT:alert(1)"`
is caught. The results are now the same in a browser, in Node and in a
worker (SSR).

- `noJavaScriptUri` (used by `canopy/svg` for `href`, `xlink:href`, `to`,
  `values` and `from`, and by `canopy/kit` for image sources) strips only
  URIs that run script: `javascript:` and `vbscript:`. **Relaxed:** before
  this release it also stripped every `data:` and `file:` URI. A `data:`
  URI (an inline image, for example) is kept now. Modern browsers block
  top-level navigation to `data:` URLs, and an SVG `<use>` refuses a `data:`
  reference, so these attributes cannot run script through `data:`.
- `noJavaScriptOrHtmlUri` and `noJavaScriptOrHtmlJson` (every
  `VirtualDom.attribute`, `attributeNS` and `property` value goes through
  them) strip `javascript:`, `vbscript:` and `file:` URIs, and `data:` URIs
  of documents that can run script in an `iframe`, `object` or `embed`:
  `text/html`, `application/xhtml+xml`, `image/svg+xml`, `text/xml` and
  `application/xml`, in any case and with any parameters. **Relaxed:** before
  this release every `data:` URI was stripped. Other `data:` URIs (raster
  images such as `data:image/png`, fonts, audio) are kept now. An inline SVG
  image still has to be an SVG node or a non-`data:` URL.

### Fixed

- Thunks from `lazy5`..`lazy8` are forced correctly: the view function is
  applied to each argument in turn when its arity does not match the
  argument count, instead of being called as if it were uncurried.
- Keyed children are patched synchronously in the same pass as their
  parent, not in a later animation frame, so the DOM matches the view as
  soon as the update returns.
- FFI functions carry `@name` tags, and the test helpers force thunks
  through `_VirtualDom_forceThunk`.
