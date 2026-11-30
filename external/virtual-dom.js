// Canopy VirtualDom FFI — Core virtual DOM implementation
//
// Imported in VirtualDom.can via:
//   foreign import javascript "external/virtual-dom.js" as VirtualDomFFI
//
// This is the largest single FFI module in Canopy. It contains the complete
// virtual DOM implementation: node creation, attribute handling, diffing,
// patching, and rendering. Internal helper functions (prefixed with
// _VirtualDom_) are used by the runtime but not exported to Canopy code.
// Only the functions with FFI annotations are part of the public surface.


// ============================================================================
// HELPERS
// ============================================================================


var _VirtualDom_divertHrefToApp_stack = [];
function _VirtualDom_divertHrefToApp_push(fn) { _VirtualDom_divertHrefToApp_stack.push(fn); }
function _VirtualDom_divertHrefToApp_pop() { _VirtualDom_divertHrefToApp_stack.pop(); }
function _VirtualDom_divertHrefToApp_current() { return _VirtualDom_divertHrefToApp_stack[_VirtualDom_divertHrefToApp_stack.length - 1]; }

var _VirtualDom_doc = typeof document !== 'undefined' ? document : {};


var _VirtualDom_JSON_SUCCEED = 0;

var __2_TEXT = 0;
var __2_NODE = 1;
var __2_KEYED_NODE = 2;
var __2_CUSTOM = 3;
var __2_TAGGER = 4;
var __2_THUNK = 5;
var __2_BLOCK = 6;
// <font> elements made by a view, as opposed to a page translator
var _VirtualDom_treeFonts = new WeakSet();

// view function of a block → its template, see _VirtualDom_renderBlock
var _VirtualDom_blockTemplates = new WeakMap();

// root DOM node → its tNode tree
var _VirtualDom_treeMap = new WeakMap();

// how many nodes with a value, checked or selectedIndex were rendered so far
var _VirtualDom_liveCount = 0;

// Facts are looked up with `in` and enumerated with `for in`, so they must not
// inherit the names on Object.prototype ("toString", "constructor", ...). A
// constructor with an empty prototype keeps the objects in fast mode, which
// Object.create(null) does not.
function _VirtualDom_Facts() {}
_VirtualDom_Facts.prototype = Object.create(null);
var _VirtualDom_noFacts = new _VirtualDom_Facts();


// The children of a <template> element live in its content fragment.
function _VirtualDom_kidHost(domNode, tag)
{
	return tag === 'template' && domNode.content || domNode;
}


function _VirtualDom_toHandlerInt(handler)
{
	if (__canopy_debug)
	{
		switch (handler.$)
		{
			case 'Normal': return 0;
			case 'MayStopPropagation': return 1;
			case 'MayPreventDefault': return 2;
			case 'Custom': return 3;
		}
	}
	return handler.$;
}


function _VirtualDom_isOk(result)
{
	return result.$ === (__canopy_debug ? 'Ok' : 0);
}


/**
 * Initialize a virtual DOM application by replacing a DOM node with the
 * rendered virtual node tree. Used internally by the runtime to bootstrap
 * Canopy applications.
 * @canopy-type Node msg -> Json.Decode.Decoder flags -> a -> b -> {}
 * @name init
 */
var init = F4(function(virtualNode, flagDecoder, debugMetadata, args)
{
	// NOTE: this function needs _Platform_export available to work

	var node = args['node'];

	node.parentNode.replaceChild(
		_VirtualDom_renderDomNode(virtualNode, function() {}),
		node
	);

	return {};
});



// ============================================================================
// TEXT
// ============================================================================


/**
 * Create a virtual text node containing the given string. The string will be
 * escaped by the browser so it appears exactly as specified.
 * @canopy-type String -> Node msg
 * @name text
 * @param {string} string - The text content
 * @returns {Object} A virtual text node
 */
function text(string)
{
	return {
		$: __2_TEXT,
		__text: string
	};
}



// ============================================================================
// NODE
// ============================================================================


/**
 * Create a namespaced virtual DOM node. The namespace is used for SVG and
 * MathML elements. Pass undefined for standard HTML elements. Returns a
 * curried function that takes a fact list and child list.
 * @canopy-type String -> String -> List (Attribute msg) -> List (Node msg) -> Node msg
 * @name nodeNS
 * @param {string|undefined} namespace - XML namespace URI, or undefined for HTML
 * @param {string} tag - Element tag name
 * @returns {Function} Curried function accepting facts and kids
 */
var nodeNS = F4(function(namespace, tag, factList, kidList)
{
	for (var kids = []; kidList.b; kidList = kidList.b) // WHILE_CONS
	{
		kids.push(kidList.a);
	}

	return {
		$: __2_NODE,
		__tag: tag,
		__facts: _VirtualDom_organizeFacts(factList),
		__kids: kids,
		__namespace: namespace
	};
});


/**
 * Create a virtual DOM node without a namespace (standard HTML). This is
 * a convenience wrapper around nodeNS with namespace set to undefined.
 * @canopy-type String -> List (Attribute msg) -> List (Node msg) -> Node msg
 * @name node
 * @param {string} tag - Element tag name
 * @returns {Function} Curried function accepting facts and kids
 */
var node = F3(function(tag, factList, kidList)
{
	return A4(nodeNS, undefined, tag, factList, kidList);
});

// Shared with other FFI files (browser.js builds the <body> vnode of
// Browser.document / Browser.application with it). The compiler re-exports only
// top-level `_Module_name` declarations across FFI files (to globalThis in the
// ESM build, out of the IIFE in the classic one); `node` itself is reachable
// only as VirtualDomFFI.node, so without this alias browser.js threw
// "ReferenceError: _VirtualDom_node is not defined" on the first draw.
var _VirtualDom_node = node;



// ============================================================================
// KEYED NODE
// ============================================================================


/**
 * Create a namespaced keyed virtual DOM node. Each child is a (key, node)
 * pair that enables more efficient list diffing when children are reordered,
 * inserted, or removed.
 * @canopy-type String -> String -> List (Attribute msg) -> List ( String, Node msg ) -> Node msg
 * @name keyedNodeNS
 * @param {string|undefined} namespace - XML namespace URI, or undefined for HTML
 * @param {string} tag - Element tag name
 * @returns {Function} Curried function accepting facts and keyed kids
 */
var keyedNodeNS = F4(function(namespace, tag, factList, kidList)
{
	for (var kids = []; kidList.b; kidList = kidList.b) // WHILE_CONS
	{
		kids.push(kidList.a);
	}

	return {
		$: __2_KEYED_NODE,
		__tag: tag,
		__facts: _VirtualDom_organizeFacts(factList),
		__kids: kids,
		__namespace: namespace
	};
});


/**
 * Create a keyed virtual DOM node without a namespace (standard HTML).
 * Convenience wrapper around keyedNodeNS with namespace set to undefined.
 * @canopy-type String -> List (Attribute msg) -> List ( String, Node msg ) -> Node msg
 * @name keyedNode
 * @param {string} tag - Element tag name
 * @returns {Function} Curried function accepting facts and keyed kids
 */
var keyedNode = F3(function(tag, factList, kidList)
{
	return A4(keyedNodeNS, undefined, tag, factList, kidList);
});



// ============================================================================
// CUSTOM
// ============================================================================


/**
 * Create a custom virtual DOM node backed by a user-supplied render function
 * and diff function. Used internally for embedding non-virtual-DOM widgets.
 * @canopy-type List (Attribute msg) -> model -> (model -> DomNode) -> (model -> model -> Maybe Patch) -> Node msg
 * @name custom
 */
function _VirtualDom_custom(factList, model, render, diff)
{
	return {
		$: __2_CUSTOM,
		__facts: _VirtualDom_organizeFacts(factList),
		__model: model,
		__render: render,
		__diff: diff
	};
}



// ============================================================================
// MAP
// ============================================================================


/**
 * Transform the messages produced by a virtual DOM node by applying a
 * function to each message. This is essential for composing nested
 * components in the Canopy Architecture.
 * @canopy-type (a -> msg) -> Node a -> Node msg
 * @name map
 * @param {Function} tagger - Function to transform messages
 * @param {Object} node - Virtual DOM node whose messages to transform
 * @returns {Object} A tagger virtual node wrapping the original
 */
var map = F2(function(tagger, node)
{
	return {
		$: __2_TAGGER,
		__tagger: tagger,
		__node: node
	};
});



// ============================================================================
// LAZY
// ============================================================================


/**
 * Create a thunk (lazy) virtual node. The thunk stores references for
 * equality checking and a deferred computation. During diffing, if all
 * refs are referentially equal to the previous render, the subtree is
 * skipped entirely.
 *
 * When thunk is null, the computation is derived directly from refs:
 * refs[0] is the view function and refs[1..n] are its arguments. This
 * avoids allocating a separate closure object per lazy call.
 *
 * @param {Array} refs - Reference values for equality checking
 * @param {Function|null} thunk - Deferred computation, or null to derive from refs
 * @returns {Object} A thunk virtual node
 */
function _VirtualDom_thunk(refs, thunk)
{
	return {
		$: __2_THUNK,
		__refs: refs,
		__thunk: thunk,
		__node: undefined
	};
}

/**
 * Force a thunk node to produce its virtual DOM node, caching the result.
 * Supports both closure-based thunks (__thunk !== null) and refs-based
 * thunks (__thunk === null) where refs[0] is the function and refs[1..n]
 * are its arguments.
 */
function _VirtualDom_forceThunk(vNode)
{
	if (vNode.__node) { return vNode.__node; }
	var thunkFn = vNode.__thunk;
	if (thunkFn)
	{
		vNode.__node = thunkFn();
		return vNode.__node;
	}
	var refs = vNode.__refs;
	var fn = refs[0];
	switch (refs.length)
	{
		case 2: vNode.__node = fn(refs[1]); break;
		case 3: vNode.__node = A2(fn, refs[1], refs[2]); break;
		case 4: vNode.__node = A3(fn, refs[1], refs[2], refs[3]); break;
		case 5: vNode.__node = A4(fn, refs[1], refs[2], refs[3], refs[4]); break;
		default:
			// lazy5..lazy8: apply the curried view function to every argument,
			// with the uncurried fast path when its arity matches (as A5..A8 do).
			var args = refs.slice(1);
			vNode.__node = fn.a === args.length
				? fn.f.apply(null, args)
				: args.reduce(function(partial, arg) { return partial(arg); }, fn);
	}
	return vNode.__node;
}

/**
 * Render a block vnode by cloning a DOM template. The second render of a view
 * function saves a deep clone of what it built; later renders clone that
 * template in one native call and then fill in what differs.
 *
 * Views are free to return a different shape per call, so a clone is only used
 * when the new vnode has exactly the structure of the template. Everything
 * else renders the normal way.
 */
function _VirtualDom_renderBlock(vNode, forcedVNode, eventNode)
{
	var func = vNode.__refs[0];
	var cached = _VirtualDom_blockTemplates.get(func);

	if (cached && cached.__template && _VirtualDom_sameShape(cached.__shape, forcedVNode))
	{
		return _VirtualDom_hydrateClone(cached.__template.cloneNode(true), forcedVNode, cached.__shape, eventNode);
	}

	var tNode = _VirtualDom_render(forcedVNode, eventNode);

	// A function seen once may be a closure that is never used again.
	if (!cached)
	{
		_VirtualDom_blockTemplates.set(func, { __template: null, __shape: null });
	}
	else if (!cached.__template)
	{
		cached.__template = _VirtualDom_tNodeDomNode(tNode).cloneNode(true);
		cached.__shape = forcedVNode;
	}
	return tNode;
}


/**
 * Whether y has the structure of x: the same node types, tags, namespaces and
 * number of children. Custom nodes hold state a clone cannot copy.
 */
function _VirtualDom_sameShape(x, y)
{
	x = _VirtualDom_forced(x);
	y = _VirtualDom_forced(y);
	var tag = x.$;
	if (tag !== y.$ || tag === __2_CUSTOM) { return false; }
	if (tag === __2_TEXT) { return true; }
	if (tag === __2_TAGGER) { return _VirtualDom_sameShape(x.__node, y.__node); }

	var xKids = x.__kids;
	var yKids = y.__kids;
	if (x.__tag !== y.__tag || x.__namespace !== y.__namespace || xKids.length !== yKids.length) { return false; }
	for (var i = 0; i < xKids.length; i++)
	{
		if (!_VirtualDom_sameShape(
			tag === __2_NODE ? xKids[i] : xKids[i].b,
			tag === __2_NODE ? yKids[i] : yKids[i].b)) { return false; }
	}
	return true;
}


function _VirtualDom_forced(vNode)
{
	while (vNode.$ === __2_THUNK || vNode.$ === __2_BLOCK) { vNode = _VirtualDom_forceThunk(vNode); }
	return vNode;
}


/**
 * Make a cloned template show vNode, and return its tNode. `shape` is the
 * vnode the template was made of. A clone has the attributes and styles of the
 * template but none of its listeners or properties.
 */
function _VirtualDom_hydrateClone(domNode, vNode, shape, eventNode)
{
	vNode = _VirtualDom_forced(vNode);
	shape = _VirtualDom_forced(shape);

	if (vNode.$ === __2_TEXT)
	{
		if (vNode.__text !== shape.__text) { domNode.data = vNode.__text; }
		return { __domNode: domNode };
	}

	if (vNode.$ === __2_TAGGER)
	{
		var eventTNode = _VirtualDom_eventTNode(vNode, eventNode);
		while (vNode.$ === __2_TAGGER) { vNode = vNode.__node; shape = shape.__node; }
		eventTNode.__child = _VirtualDom_hydrateClone(domNode, vNode, shape, eventTNode.__eventNode);
		return eventTNode;
	}

	_VirtualDom_adopt(domNode, vNode);

	var facts = vNode.__facts;
	if (facts !== shape.__facts)
	{
		var factsDiff = _VirtualDom_diffFacts(shape.__facts, facts);
		if (factsDiff)
		{
			factsDiff['a__1_EVENT'] = undefined;
			_VirtualDom_applyFacts(domNode, eventNode, factsDiff);
		}
	}
	if (facts['a__1_EVENT']) { _VirtualDom_applyEvents(domNode, eventNode, facts['a__1_EVENT']); }
	_VirtualDom_applyProps(domNode, facts);

	var keyed = vNode.$ === __2_KEYED_NODE;
	var kids = vNode.__kids;
	var shapeKids = shape.__kids;
	var tNodeKids = new Array(kids.length);
	var kidDomNode = _VirtualDom_kidHost(domNode, vNode.__tag).firstChild;
	for (var i = 0; i < kids.length; i++)
	{
		tNodeKids[i] = _VirtualDom_hydrateClone(
			kidDomNode,
			keyed ? kids[i].b : kids[i],
			keyed ? shapeKids[i].b : shapeKids[i],
			eventNode
		);
		kidDomNode = kidDomNode.nextSibling;
	}

	_VirtualDom_syncSelect(domNode, facts);
	return { __domNode: domNode, __kids: tNodeKids };
}


/**
 * Whether a forced vNode holds controlled properties anywhere below it. The
 * answer is kept on the vNode, so skipping an unchanged lazy node that has no
 * inputs costs one property read.
 */
function _VirtualDom_hasLiveProps(vNode)
{
	vNode = _VirtualDom_forced(vNode);
	while (vNode.$ === __2_TAGGER) { vNode = _VirtualDom_forced(vNode.__node); }
	if (vNode.$ !== __2_NODE && vNode.$ !== __2_KEYED_NODE) { return false; }
	if (vNode.__live !== undefined) { return vNode.__live; }

	var facts = vNode.__facts;
	var live = 'value' in facts || 'checked' in facts || 'selectedIndex' in facts;
	var kids = vNode.__kids;
	for (var i = 0; !live && i < kids.length; i++)
	{
		live = _VirtualDom_hasLiveProps(vNode.$ === __2_KEYED_NODE ? kids[i].b : kids[i]);
	}
	return vNode.__live = live;
}


/**
 * Write the controlled properties (value, checked, selectedIndex) of an
 * unchanged vNode to the DOM. Used when a lazy node is skipped, so that
 * controlled inputs stay in sync with the model.
 */
function _VirtualDom_quickVisit(vNode, tNode)
{
	if (!_VirtualDom_hasLiveProps(vNode)) { return; }

	vNode = _VirtualDom_forced(vNode);
	while (vNode.$ === __2_TAGGER) { vNode = _VirtualDom_forced(vNode.__node); }
	while (tNode.__child) { tNode = tNode.__child; }

	var domNode = tNode.__domNode;
	var facts = vNode.__facts;
	if ('value' in facts && domNode.value !== facts.value) { domNode.value = facts.value; }
	if ('checked' in facts && domNode.checked !== facts.checked) { domNode.checked = facts.checked; }
	if ('selectedIndex' in facts && domNode.selectedIndex !== facts.selectedIndex) { domNode.selectedIndex = facts.selectedIndex; }

	var kids = vNode.__kids;
	for (var i = 0; i < kids.length; i++)
	{
		_VirtualDom_quickVisit(vNode.$ === __2_KEYED_NODE ? kids[i].b : kids[i], tNode.__kids[i]);
	}
}


/**
 * Lazily evaluate a view function with one argument. The virtual DOM subtree
 * is only rebuilt when the argument changes (by reference equality).
 * @canopy-type (a -> Node msg) -> a -> Node msg
 * @name lazy
 * @param {Function} func - View function
 * @param {*} a - Argument to check for changes
 * @returns {Object} A thunk virtual node
 */
var lazy = F2(function(func, a)
{
	return _VirtualDom_thunk([func, a], null);
});

/**
 * Lazily evaluate a view function with two arguments. The subtree is only
 * rebuilt when either argument changes (by reference equality).
 * @canopy-type (a -> b -> Node msg) -> a -> b -> Node msg
 * @name lazy2
 * @param {Function} func - View function
 * @param {*} a - First argument
 * @param {*} b - Second argument
 * @returns {Object} A thunk virtual node
 */
var lazy2 = F3(function(func, a, b)
{
	return _VirtualDom_thunk([func, a, b], null);
});

/**
 * Lazily evaluate a view function with three arguments. The subtree is only
 * rebuilt when any argument changes (by reference equality).
 * @canopy-type (a -> b -> c -> Node msg) -> a -> b -> c -> Node msg
 * @name lazy3
 * @param {Function} func - View function
 * @param {*} a - First argument
 * @param {*} b - Second argument
 * @param {*} c - Third argument
 * @returns {Object} A thunk virtual node
 */
var lazy3 = F4(function(func, a, b, c)
{
	return _VirtualDom_thunk([func, a, b, c], null);
});

/**
 * Lazily evaluate a view function with four arguments. The subtree is only
 * rebuilt when any argument changes (by reference equality).
 * @canopy-type (a -> b -> c -> d -> Node msg) -> a -> b -> c -> d -> Node msg
 * @name lazy4
 * @param {Function} func - View function
 * @param {*} a - First argument
 * @param {*} b - Second argument
 * @param {*} c - Third argument
 * @param {*} d - Fourth argument
 * @returns {Object} A thunk virtual node
 */
var lazy4 = F5(function(func, a, b, c, d)
{
	return _VirtualDom_thunk([func, a, b, c, d], null);
});

/**
 * Lazily evaluate a view function with five arguments. The subtree is only
 * rebuilt when any argument changes (by reference equality).
 * @canopy-type (a -> b -> c -> d -> e -> Node msg) -> a -> b -> c -> d -> e -> Node msg
 * @name lazy5
 * @param {Function} func - View function
 * @param {*} a - First argument
 * @param {*} b - Second argument
 * @param {*} c - Third argument
 * @param {*} d - Fourth argument
 * @param {*} e - Fifth argument
 * @returns {Object} A thunk virtual node
 */
var lazy5 = F6(function(func, a, b, c, d, e)
{
	return _VirtualDom_thunk([func, a, b, c, d, e], null);
});

/**
 * Lazily evaluate a view function with six arguments. The subtree is only
 * rebuilt when any argument changes (by reference equality).
 * @canopy-type (a -> b -> c -> d -> e -> f -> Node msg) -> a -> b -> c -> d -> e -> f -> Node msg
 * @name lazy6
 * @param {Function} func - View function
 * @param {*} a - First argument
 * @param {*} b - Second argument
 * @param {*} c - Third argument
 * @param {*} d - Fourth argument
 * @param {*} e - Fifth argument
 * @param {*} f - Sixth argument
 * @returns {Object} A thunk virtual node
 */
var lazy6 = F7(function(func, a, b, c, d, e, f)
{
	return _VirtualDom_thunk([func, a, b, c, d, e, f], null);
});

/**
 * Lazily evaluate a view function with seven arguments. The subtree is only
 * rebuilt when any argument changes (by reference equality).
 * @canopy-type (a -> b -> c -> d -> e -> f -> g -> Node msg) -> a -> b -> c -> d -> e -> f -> g -> Node msg
 * @name lazy7
 * @param {Function} func - View function
 * @param {*} a - First argument
 * @param {*} b - Second argument
 * @param {*} c - Third argument
 * @param {*} d - Fourth argument
 * @param {*} e - Fifth argument
 * @param {*} f - Sixth argument
 * @param {*} g - Seventh argument
 * @returns {Object} A thunk virtual node
 */
var lazy7 = F8(function(func, a, b, c, d, e, f, g)
{
	return _VirtualDom_thunk([func, a, b, c, d, e, f, g], null);
});

/**
 * Lazily evaluate a view function with eight arguments. The subtree is only
 * rebuilt when any argument changes (by reference equality).
 * @canopy-type (a -> b -> c -> d -> e -> f -> g -> h -> Node msg) -> a -> b -> c -> d -> e -> f -> g -> h -> Node msg
 * @name lazy8
 * @param {Function} func - View function
 * @param {*} a - First argument
 * @param {*} b - Second argument
 * @param {*} c - Third argument
 * @param {*} d - Fourth argument
 * @param {*} e - Fifth argument
 * @param {*} f - Sixth argument
 * @param {*} g - Seventh argument
 * @param {*} h - Eighth argument
 * @returns {Object} A thunk virtual node
 */
var lazy8 = F9(function(func, a, b, c, d, e, f, g, h)
{
	return _VirtualDom_thunk([func, a, b, c, d, e, f, g, h], null);
});


/**
 * Like lazy2, but uses template cloning for faster initial rendering of
 * repeated identical structures. The first call renders normally and caches
 * the DOM structure as a template keyed to `func`. Subsequent calls clone that
 * template (one native cloneNode call) then patch only what changed.
 * Ideal for list items where all rows share the same HTML structure.
 * @canopy-type (a -> b -> Node msg) -> a -> b -> Node msg
 * @name block2
 */
var block2 = F3(function(func, a, b)
{
	return { $: __2_BLOCK, __refs: [func, a, b], __node: undefined };
});

/**
 * Like lazy3, but uses template cloning for faster initial rendering.
 * @canopy-type (a -> b -> c -> Node msg) -> a -> b -> c -> Node msg
 * @name block3
 */
var block3 = F4(function(func, a, b, c)
{
	return { $: __2_BLOCK, __refs: [func, a, b, c], __node: undefined };
});



// ============================================================================
// FACTS (Attributes, Properties, Styles, Events)
// ============================================================================


/**
 * Create an event handler fact. Wraps a handler (decoder + behavior tag)
 * so it can be attached to a virtual DOM node and later bound to a real
 * DOM event listener.
 * @canopy-type String -> Handler msg -> Attribute msg
 * @name on
 * @param {string} key - DOM event name (e.g. "click", "input")
 * @param {Object} handler - Handler value containing decoder and behavior tag
 * @returns {Object} An event fact record
 */
var on = F2(function(key, handler)
{
	return {
		$: 'a__1_EVENT',
		__key: key,
		__value: handler,
		__facts: null
	};
});

/**
 * Create a CSS style fact. Multiple styles on the same node are merged by
 * the fact organizer.
 * @canopy-type String -> String -> Attribute msg
 * @name style
 * @param {string} key - CSS property name (e.g. "backgroundColor")
 * @param {string} value - CSS property value (e.g. "red")
 * @returns {Object} A style fact record
 */
var style = F2(function(key, value)
{
	return {
		$: 'a__1_STYLE',
		__key: key,
		__value: value,
		__facts: null
	};
});

/**
 * Create a DOM property fact. Properties are set via JavaScript property
 * assignment (e.g. `node.className = 'foo'`) rather than setAttribute.
 * The value is a Json.Decode.Value (wrapped JS value).
 * @canopy-type String -> Json.Decode.Value -> Attribute msg
 * @name property
 * @param {string} key - Property name (e.g. "className", "htmlFor")
 * @param {*} value - Json-wrapped property value
 * @returns {Object} A property fact record
 */
var property = F2(function(key, value)
{
	return {
		$: 'a__1_PROP',
		__key: key,
		__value: value,
		__facts: null
	};
});

/**
 * Create an HTML attribute fact. Attributes are set via setAttribute
 * (e.g. `node.setAttribute('class', 'foo')`).
 * @canopy-type String -> String -> Attribute msg
 * @name attribute
 * @param {string} key - Attribute name (e.g. "class", "for")
 * @param {string} value - Attribute value
 * @returns {Object} An attribute fact record
 */
var attribute = F2(function(key, value)
{
	return {
		$: 'a__1_ATTR',
		__key: key,
		__value: value,
		__facts: null
	};
});

/**
 * Create a namespaced HTML attribute fact. Used for XML-namespaced
 * attributes like xlink:href in SVG.
 * @canopy-type String -> String -> String -> Attribute msg
 * @name attributeNS
 * @param {string} namespace - XML namespace URI
 * @param {string} key - Attribute name
 * @param {string} value - Attribute value
 * @returns {Object} A namespaced attribute fact record
 */
var attributeNS = F3(function(namespace, key, value)
{
	return {
		$: 'a__1_ATTR_NS',
		__key: key,
		__value: { __namespace: namespace, __value: value },
		__facts: null
	};
});



// ============================================================================
// XSS ATTACK VECTOR CHECKS
//
// Tabs and newlines can appear inside a URI scheme and it still works, so
// '\tjava\tSCRIPT:alert("!!!")' and 'javascript:alert("!!!")' are the same
// in practice. _VirtualDom_uriScheme reads a scheme the way a browser does.
// ============================================================================


var _VirtualDom_RE_script = /^(?:[^:]*:)?script$/i;
var _VirtualDom_RE_on_formAction = /^(on|formAction$|srcdoc$)/i;


/**
 * Sanitize tag names by replacing "script" with "p" to prevent XSS via
 * injected script elements.
 * @canopy-type String -> String
 * @name noScript
 * @param {string} tag - Tag name to sanitize
 * @returns {string} Sanitized tag name ("p" if script, otherwise unchanged)
 */
function noScript(tag)
{
	return _VirtualDom_RE_script.test(tag) ? 'p' : tag;
}

/**
 * Sanitize attribute keys by prefixing "on*" event handlers and "formAction"
 * with "data-" to prevent XSS via inline event handlers.
 * @canopy-type String -> String
 * @name noOnOrFormAction
 * @param {string} key - Attribute key to sanitize
 * @returns {string} Sanitized key (prefixed with "data-" if dangerous)
 */
function noOnOrFormAction(key)
{
	return _VirtualDom_RE_on_formAction.test(key) ? 'data-' + key : key;
}

/**
 * Sanitize property keys by prefixing "innerHTML" and "formAction" with
 * "data-" to prevent XSS via dangerous DOM properties.
 * @canopy-type String -> String
 * @name noInnerHtmlOrFormAction
 * @param {string} key - Property key to sanitize
 * @returns {string} Sanitized key (prefixed with "data-" if dangerous)
 */
function noInnerHtmlOrFormAction(key)
{
	return key == 'innerHTML' || key == 'outerHTML' || key == 'formAction' || key == 'srcdoc' ? 'data-' + key : key;
}

/**
 * URI schemes that run script when followed or loaded. They are blocked by
 * every URI sanitizer.
 */
var _VirtualDom_SCRIPT_SCHEMES = ['javascript', 'vbscript'];

/**
 * The scheme of a URI as a browser reads it, lowercased, or null for a
 * relative URI. Browsers drop leading C0 controls and spaces and ignore tabs
 * and newlines anywhere, so '\tjava\tSCRIPT:alert(1)' has the scheme
 * "javascript". This does not depend on `location` or the URL API, so the
 * result is the same in a browser, in Node and in a worker (SSR).
 * @param {string} value
 * @returns {string|null}
 */
function _VirtualDom_uriScheme(value)
{
	if (value.indexOf(':') < 0) { return null; }
	var cleaned = value.replace(/^[\u0000-\u0020]+/, '').replace(/[\t\n\r]/g, '');
	var match = /^([a-z][a-z0-9+.\-]*):/i.exec(cleaned);
	return match ? match[1].toLowerCase() : null;
}

/**
 * The media type of a data: URI (lowercased, without parameters).
 * @param {string} value - a URI whose scheme is "data"
 * @returns {string}
 */
function _VirtualDom_dataMediaType(value)
{
	var cleaned = value.replace(/[\u0000-\u0020]/g, '');
	var body = cleaned.slice(cleaned.indexOf(':') + 1);
	var end = body.search(/[;,]/);
	return (end < 0 ? body : body.slice(0, end)).toLowerCase();
}

/**
 * True for a URI that runs script (javascript:, vbscript:).
 * @param {string} value
 * @returns {boolean}
 */
function _VirtualDom_isScriptUri(value)
{
	if (typeof value !== 'string') return false;
	var scheme = _VirtualDom_uriScheme(value);
	return scheme !== null && _VirtualDom_SCRIPT_SCHEMES.indexOf(scheme) >= 0;
}

/**
 * Media types of data: URIs that load a document able to run script when
 * used as an iframe, object or embed source: HTML, XHTML, SVG and generic
 * XML (which can carry XHTML or SVG elements).
 */
var _VirtualDom_SCRIPT_DOCUMENT_TYPES = [
	'text/html',
	'application/xhtml+xml',
	'image/svg+xml',
	'text/xml',
	'application/xml'
];

/**
 * True for a URI that runs script or loads a document with script: the
 * script schemes, file:, and data: URIs of a script-capable document
 * (`_VirtualDom_SCRIPT_DOCUMENT_TYPES`). Other data: URIs (raster images,
 * fonts, audio) are allowed, so `img` sources such as
 * "data:image/png;base64,..." keep working.
 * @param {string} value
 * @returns {boolean}
 */
function _VirtualDom_isDangerousUri(value)
{
	if (typeof value !== 'string') return false;
	var scheme = _VirtualDom_uriScheme(value);
	if (scheme === null) return false;
	if (_VirtualDom_SCRIPT_SCHEMES.indexOf(scheme) >= 0 || scheme === 'file') return true;
	if (scheme !== 'data') return false;
	return _VirtualDom_SCRIPT_DOCUMENT_TYPES.indexOf(_VirtualDom_dataMediaType(value)) >= 0;
}

/**
 * Sanitize URI string values by stripping javascript: and vbscript: URIs to
 * prevent XSS.
 * @canopy-type String -> String
 * @name noJavaScriptUri
 * @param {string} value - URI value to sanitize
 * @returns {string} Empty string if the URI runs script, otherwise unchanged
 */
function noJavaScriptUri(value)
{
	return _VirtualDom_isScriptUri(value) ? '' : value;
}

/**
 * Sanitize URI string values by stripping javascript:, vbscript: and file:
 * URIs and data: URIs of script-capable documents (HTML, XHTML, SVG, XML)
 * to prevent XSS. Other data: URIs, such as raster images, are kept.
 * @canopy-type String -> String
 * @name noJavaScriptOrHtmlUri
 * @param {string} value - URI value to sanitize
 * @returns {string} Empty string if dangerous URI, otherwise unchanged
 */
function noJavaScriptOrHtmlUri(value)
{
	return _VirtualDom_isDangerousUri(value) ? '' : value;
}

/**
 * Sanitize JSON-wrapped values that might contain dangerous URIs.
 * Unwraps the JSON value, checks the string, and re-wraps if dangerous.
 * @canopy-type Json.Decode.Value -> Json.Decode.Value
 * @name noJavaScriptOrHtmlJson
 * @param {*} value - Json-wrapped value to sanitize
 * @returns {*} Json-wrapped empty string if dangerous, otherwise unchanged
 */
function noJavaScriptOrHtmlJson(value)
{
	var str = _Json_unwrap(value);
	return (typeof str === 'string' && _VirtualDom_isDangerousUri(str))
		? _Json_wrap('') : value;
}


/**
 * Check if a property key is dangerous (could cause prototype pollution).
 * Blocks __proto__, constructor, and prototype to prevent attackers from
 * polluting Object.prototype via crafted virtual DOM properties.
 * @param {string} key - Property key to check
 * @returns {boolean} True if the key is dangerous
 */
function _VirtualDom_dangerousProperty(key)
{
	return key === '__proto__' || key === 'constructor' || key === 'prototype';
}



// ============================================================================
// MAP FACTS
// ============================================================================


/**
 * Transform the messages in an attribute by applying a function. Only event
 * handler attributes are affected; style, property, and attribute facts
 * pass through unchanged.
 * @canopy-type (a -> b) -> Attribute a -> Attribute b
 * @name mapAttribute
 * @param {Function} func - Function to transform messages
 * @param {Object} attr - Attribute to transform
 * @returns {Object} Transformed attribute
 */
var mapAttribute = F2(function(func, attr)
{
	return (attr.$ === 'a__1_EVENT')
		? A2(on, attr.__key, _VirtualDom_mapHandler(func, attr.__value))
		: attr;
});

/**
 * Transform the decoder inside an event handler by mapping over the
 * decoded message value. Handles all four handler variants (Normal,
 * MayStopPropagation, MayPreventDefault, Custom).
 * @param {Function} func - Function to transform messages
 * @param {Object} handler - Event handler to transform
 * @returns {Object} Transformed handler with mapped decoder
 */
function _VirtualDom_mapHandler(func, handler)
{
	var tag = _VirtualDom_toHandlerInt(handler);

	// 0 = Normal
	// 1 = MayStopPropagation
	// 2 = MayPreventDefault
	// 3 = Custom

	return {
		$: handler.$,
		a:
			!tag
				? _Json_mapMany(func, [handler.a])
				:
			_Json_mapMany(
				tag < 3
					? _VirtualDom_mapEventTuple
					: _VirtualDom_mapEventRecord,
				[{ $: _VirtualDom_JSON_SUCCEED, __msg: func }, handler.a]
			)
	};
}

var _VirtualDom_mapEventTuple = F2(function(func, tuple)
{
	return _Utils_Tuple2(func(tuple.a), tuple.b);
});

var _VirtualDom_mapEventRecord = F2(function(func, record)
{
	return {
		message: func(record.message),
		stopPropagation: record.stopPropagation,
		preventDefault: record.preventDefault
	}
});



// ============================================================================
// ORGANIZE FACTS
//
// Converts the linked list of fact records into a plain JS object grouped
// by category (props at top level, styles/events/attrs/attrNS in sub-objects).
// ============================================================================


function _VirtualDom_organizeFacts(factList)
{
	if (!factList.b) { return _VirtualDom_noFacts; }

	// The facts of a single attribute are kept on it, so a constant attribute
	// gives the same facts every time and patching skips them. A controlled
	// property is left out: it has to be compared with the DOM every time.
	var single = factList.b.b ? null : factList.a;
	if (single)
	{
		if (single.__facts) { return single.__facts; }
		if (single.$ === 'a__1_PROP'
			&& (single.__key === 'value' || single.__key === 'checked' || single.__key === 'selectedIndex'))
		{
			single = null;
		}
	}

	for (var facts = new _VirtualDom_Facts(); factList.b; factList = factList.b) // WHILE_CONS
	{
		var entry = factList.a;

		var tag = entry.$;
		var key = entry.__key;
		var value = entry.__value;

		if (tag === 'a__1_PROP')
		{
			if (_VirtualDom_dangerousProperty(key)) { continue; }

			(key === 'className')
				? _VirtualDom_addClass(facts, key, _Json_unwrap(value))
				: facts[key] = _Json_unwrap(value);

			continue;
		}

		// spelled out, because a computed key is slow in this hot loop
		var subFacts =
			tag === 'a__1_ATTR' ? facts['a__1_ATTR'] || (facts['a__1_ATTR'] = new _VirtualDom_Facts()) :
			tag === 'a__1_EVENT' ? facts['a__1_EVENT'] || (facts['a__1_EVENT'] = new _VirtualDom_Facts()) :
			tag === 'a__1_STYLE' ? facts['a__1_STYLE'] || (facts['a__1_STYLE'] = new _VirtualDom_Facts()) :
			facts[tag] || (facts[tag] = new _VirtualDom_Facts());

		// the same attribute name can be used in several namespaces
		if (tag === 'a__1_ATTR_NS')
		{
			subFacts[value.__namespace + ' ' + key] = { __namespace: value.__namespace, __key: key, __value: value.__value };
			continue;
		}

		(tag === 'a__1_ATTR' && key === 'class')
			? _VirtualDom_addClass(subFacts, key, value)
			: subFacts[key] = value;
	}

	if (single) { single.__facts = facts; }
	return facts;
}

function _VirtualDom_addClass(object, key, newClass)
{
	var classes = object[key];
	object[key] = classes ? classes + ' ' + newClass : newClass;
}



// ============================================================================
// tNODE DATA STRUCTURE
//
// A tNode is a parallel tree that stores DOM node references alongside the
// virtual DOM tree. This eliminates the need to walk the live DOM during
// diff+patch, making the implementation immune to browser extensions
// (Grammarly, password managers, ad blockers) that inject/remove DOM nodes.
//
// Structure by vnode type:
//   TEXT:       { __domNode }
//   NODE:       { __domNode, __kids: [tNode] }
//   KEYED_NODE: { __domNode, __kids: [tNode] }
//   CUSTOM:     { __domNode }
//   TAGGER:     { __tagger, __child: tNode }
//   THUNK:      (delegates to inner node's tNode)
// ============================================================================


// ============================================================================
// RENDER
//
// Convert a virtual DOM tree into real DOM nodes AND build the parallel tNode
// tree. The eventNode parameter is a function (sendToApp) that dispatches
// messages. Tagger nodes wrap it via function composition.
//
// Returns a tNode. The DOM node is stored in tNode.__domNode (or in the
// innermost tNode for tagger chains).
// ============================================================================


function _VirtualDom_render(vNode, eventNode)
{
	var tag = vNode.$;

	if (tag === __2_THUNK || tag === __2_BLOCK)
	{
		var forcedVNode = _VirtualDom_forceThunk(vNode);
		if (tag === __2_BLOCK)
		{
			if (_VirtualDom_hasLiveProps(forcedVNode)) { _VirtualDom_liveCount++; }
			return _VirtualDom_renderBlock(vNode, forcedVNode, eventNode);
		}
		// remember here whether there are live props, so that the first skip of
		// this thunk does not have to look for them
		var liveBefore = _VirtualDom_liveCount;
		var tNode = _VirtualDom_render(forcedVNode, eventNode);
		if (forcedVNode.$ === __2_NODE || forcedVNode.$ === __2_KEYED_NODE)
		{
			forcedVNode.__live = _VirtualDom_liveCount !== liveBefore;
		}
		return tNode;
	}

	if (tag === __2_TEXT)
	{
		var domNode = _VirtualDom_doc.createTextNode(vNode.__text);
		return { __domNode: domNode };
	}

	if (tag === __2_TAGGER)
	{
		var eventTNode = _VirtualDom_eventTNode(vNode, eventNode);
		eventTNode.__child = _VirtualDom_render(_VirtualDom_untagged(vNode), eventTNode.__eventNode);
		return eventTNode;
	}

	if (tag === __2_CUSTOM)
	{
		var domNode = vNode.__render(vNode.__model);
		_VirtualDom_applyFacts(domNode, eventNode, vNode.__facts);
		return { __domNode: domNode };
	}

	// at this point `tag` must be __2_NODE or __2_KEYED_NODE

	var domNode = vNode.__namespace
		? _VirtualDom_doc.createElementNS(vNode.__namespace, vNode.__tag)
		: _VirtualDom_doc.createElement(vNode.__tag);

	_VirtualDom_adopt(domNode, vNode);
	_VirtualDom_applyFacts(domNode, eventNode, vNode.__facts);

	var kids = vNode.__kids;
	var host = _VirtualDom_kidHost(domNode, vNode.__tag);
	var tNodeKids = new Array(kids.length);
	for (var i = 0; i < kids.length; i++)
	{
		var kidTNode = _VirtualDom_render(tag === __2_NODE ? kids[i] : kids[i].b, eventNode);
		tNodeKids[i] = kidTNode;
		host.appendChild(_VirtualDom_tNodeDomNode(kidTNode));
	}

	var facts = vNode.__facts;
	if (facts !== _VirtualDom_noFacts && ('value' in facts || 'checked' in facts || 'selectedIndex' in facts))
	{
		_VirtualDom_liveCount++;
		_VirtualDom_syncSelect(domNode, facts);
	}

	return { __domNode: domNode, __kids: tNodeKids };
}


/**
 * A <select>'s `value` / `selectedIndex` can only pick an option that is
 * already in it, but facts are applied before the children are rendered (on
 * create) or patched (on update). Re-apply them once the options are in place.
 * The `in` checks keep this to two property lookups for every other element.
 */
function _VirtualDom_syncSelect(domNode, facts)
{
	if (('value' in facts || 'selectedIndex' in facts) && domNode.localName === 'select')
	{
		if ('value' in facts && domNode.value !== facts.value) { domNode.value = facts.value; }
		if ('selectedIndex' in facts && domNode.selectedIndex !== facts.selectedIndex) { domNode.selectedIndex = facts.selectedIndex; }
	}
}


/**
 * Extract the DOM node from a tNode. For tagger tNodes, this walks down to
 * the innermost child where the actual DOM node lives.
 */
function _VirtualDom_tNodeDomNode(tNode)
{
	while (tNode.__child)
	{
		tNode = tNode.__child;
	}
	return tNode.__domNode;
}


/**
 * The tNode of a tagger chain. Its event node is created once and updated in
 * place, so listeners below it always use the taggers of the latest view, also
 * those in a lazy subtree that is skipped because nothing in it changed.
 */
function _VirtualDom_eventTNode(vNode, eventNode)
{
	function send(msg, isSync)
	{
		var taggers = send.__taggers;
		for (var i = taggers.length; i--; ) { msg = taggers[i](msg); }
		return send.__parent(msg, isSync);
	}
	send.__taggers = _VirtualDom_taggers(vNode);
	send.__parent = eventNode;
	return { __eventNode: send, __child: undefined };
}


/** The taggers of a chain of tagger nodes, outermost first. */
function _VirtualDom_taggers(vNode)
{
	var taggers = [];
	for (; vNode.$ === __2_TAGGER; vNode = vNode.__node) { taggers.push(vNode.__tagger); }
	return taggers;
}


/** What a chain of tagger nodes is wrapped around. */
function _VirtualDom_untagged(vNode)
{
	while (vNode.$ === __2_TAGGER) { vNode = vNode.__node; }
	return vNode;
}


/**
 * Every element made from or matched with a vnode passes here. In a
 * Browser.application, links are handed to the program.
 */
function _VirtualDom_adopt(domNode, vNode)
{
	if (vNode.__tag === 'font') { _VirtualDom_treeFonts.add(domNode); }
	if (vNode.__tag !== 'a') { return; }
	var divert = _VirtualDom_divertHrefToApp_current();
	if (divert) { domNode.addEventListener('click', divert(domNode)); }
}


/**
 * Legacy render adapter: returns just the DOM node (for call sites that
 * expect a plain DOM node). Creates the tNode internally but only returns
 * the DOM node.
 */
function _VirtualDom_renderDomNode(vNode, eventNode)
{
	var tNode = _VirtualDom_render(vNode, eventNode);
	return _VirtualDom_tNodeDomNode(tNode);
}



// ============================================================================
// APPLY FACTS
//
// Apply the organized facts object to a real DOM node. Dispatches to
// specialized helpers for styles, attributes, namespaced attributes,
// events, and plain properties.
// ============================================================================


function _VirtualDom_applyFacts(domNode, eventNode, facts)
{
	// Direct property access for the four known sub-object fact types is faster
	// than a for...in loop when every element has exactly one fact (the benchmark
	// common case). The for...in at the end handles plain props (rare).

	// A radio button is unchecked before its name changes, or it would take the
	// place of the checked one in the group it joins.
	if (facts.checked === false && domNode.checked) { domNode.checked = false; }

	var styles = facts['a__1_STYLE'];
	if (styles) { _VirtualDom_applyStyles(domNode, styles); }

	var events = facts['a__1_EVENT'];
	if (events) { _VirtualDom_applyEvents(domNode, eventNode, events); }

	var attrs = facts['a__1_ATTR'];
	if (attrs) { _VirtualDom_applyAttrs(domNode, attrs); }

	var attrsNS = facts['a__1_ATTR_NS'];
	if (attrsNS) { _VirtualDom_applyAttrsNS(domNode, attrsNS); }

	_VirtualDom_applyProps(domNode, facts);
}


/**
 * Write plain properties. Controlled properties go last, in this order: a
 * range clamps `value` to its `max`, a radio button joins its `name` group
 * before it is `checked`, and a selection is set on the final text.
 */
var _VirtualDom_LATE_PROPS = ['value', 'checked', 'selectedIndex', 'selectionStart', 'selectionEnd'];

function _VirtualDom_applyProps(domNode, facts)
{
	var late = false;
	for (var key in facts)
	{
		switch (key)
		{
			case 'a__1_STYLE': case 'a__1_EVENT': case 'a__1_ATTR': case 'a__1_ATTR_NS': continue;
			case 'value': case 'checked': case 'selectedIndex': case 'selectionStart': case 'selectionEnd':
				late = true;
				continue;
		}
		if (_VirtualDom_dangerousProperty(key)) { continue; }
		facts[key] === undefined
			? _VirtualDom_removeProp(domNode, key)
			: _VirtualDom_setProp(domNode, key, facts[key]);
	}

	for (var i = 0; late && i < _VirtualDom_LATE_PROPS.length; i++)
	{
		var key = _VirtualDom_LATE_PROPS[i];
		if (!(key in facts)) { continue; }
		var value = facts[key];
		if (value === undefined) { _VirtualDom_removeProp(domNode, key); continue; }
		// Compared against the live DOM so a patch does not reset the caret of
		// an input the user is typing in. An <option> without a value attribute
		// reports its TEXT as its value, so `option [value ""]` is always
		// written; it has no caret to protect.
		if (domNode[key] !== value || domNode.localName === 'option') { _VirtualDom_setProp(domNode, key, value); }
	}
}


/**
 * Some properties cannot be assigned (`type` of a textarea, `form` of a
 * button, `className` in SVG) and some reject a value (`selectionStart` of a
 * number input). Those throw; the attribute is written instead so one bad
 * property does not stop the whole view from being drawn.
 */
function _VirtualDom_setProp(domNode, key, value)
{
	try { domNode[key] = value; }
	catch (e)
	{
		if (typeof value === 'string') { _VirtualDom_setAttr(domNode, _VirtualDom_propAttr(key), value); }
	}
}


function _VirtualDom_removeProp(domNode, key)
{
	var type = typeof domNode[key];
	_VirtualDom_setProp(domNode, key, type === 'string' ? '' : type === 'boolean' ? false : null);

	// `href = ""` is a link to the current page, not "no link". Custom elements
	// decide for themselves what their properties do.
	if (key !== 'value' && domNode.localName.indexOf('-') < 0) { domNode.removeAttribute(_VirtualDom_propAttr(key)); }
}


function _VirtualDom_propAttr(key)
{
	return key === 'className' ? 'class' : key === 'htmlFor' ? 'for' : key.toLowerCase();
}


function _VirtualDom_setAttr(domNode, key, value)
{
	try { domNode.setAttribute(key, value); }
	catch (e) { key && console.error('"' + key + '" is not a valid attribute name.'); }
}



// ============================================================================
// APPLY STYLES
// ============================================================================


function _VirtualDom_applyStyles(domNode, styles)
{
	var domNodeStyle = domNode.style;

	for (var key in styles)
	{
		var value = styles[key];
		if (key.indexOf('--') === 0)
		{
			value
				? domNodeStyle.setProperty(key, value)
				: domNodeStyle.removeProperty(key);
		}
		else
		{
			_VirtualDom_setStyle(domNodeStyle, key, value);
		}
	}
}



function _VirtualDom_setStyle(domNodeStyle, key, value)
{
	try { domNodeStyle[key] = value; }
	catch (e) { /* a read-only member such as "length" */ }
}



// ============================================================================
// APPLY ATTRS
// ============================================================================


function _VirtualDom_applyAttrs(domNode, attrs)
{
	for (var key in attrs)
	{
		var value = attrs[key];
		// an empty class on a new element is no class
		if (key === 'class' && value === '' && !domNode.hasAttribute('class')) { continue; }

		typeof value !== 'undefined'
			? _VirtualDom_setAttr(domNode, key, value)
			: domNode.removeAttribute(key);
	}
}



// ============================================================================
// APPLY NAMESPACED ATTRS
// ============================================================================


function _VirtualDom_applyAttrsNS(domNode, nsAttrs)
{
	for (var key in nsAttrs)
	{
		var pair = nsAttrs[key];
		var namespace = pair.__namespace;
		var value = pair.__value;

		var name = pair.__key;

		// removing takes the local name: "href", not "xlink:href"
		typeof value !== 'undefined'
			? domNode.setAttributeNS(namespace, name, value)
			: domNode.removeAttributeNS(namespace, name.slice(name.indexOf(':') + 1));
	}
}



// ============================================================================
// APPLY EVENTS
// ============================================================================


function _VirtualDom_applyEvents(domNode, eventNode, events)
{
	var allCallbacks = domNode.__canopyEvents;
	if (!allCallbacks) { allCallbacks = new _VirtualDom_Facts(); domNode.__canopyEvents = allCallbacks; }

	for (var key in events)
	{
		var newHandler = events[key];
		var oldCallback = allCallbacks[key];

		if (!newHandler)
		{
			allCallbacks[key] = undefined;
			if (oldCallback) { domNode.removeEventListener(key, oldCallback); }
			continue;
		}

		if (oldCallback)
		{
			var oldHandler = oldCallback.__handler;
			if (oldHandler.$ === newHandler.$)
			{
				// Always update both handler and eventNode — cheap (no DOM API
				// calls) and guarantees correct tagger wrapping after diff.
				oldCallback.__handler = newHandler;
				oldCallback.__eventNode = eventNode;
				continue;
			}
			domNode.removeEventListener(key, oldCallback);
		}

		var cb = _VirtualDom_makeCallback(eventNode, newHandler);
		allCallbacks[key] = cb;
		domNode.addEventListener(key, cb,
			_VirtualDom_passiveSupported
			&& (_VirtualDom_toHandlerInt(newHandler) < 2
				? _VirtualDom_passiveTrue
				: _VirtualDom_passiveFalse)
		);
	}
}



// ============================================================================
// PASSIVE EVENTS
// ============================================================================


var _VirtualDom_passiveSupported;

try
{
	window.addEventListener('t', null, Object.defineProperty({}, 'passive', {
		get: function() { _VirtualDom_passiveSupported = true; }
	}));
	window.removeEventListener('t', null);
}
catch(e) {}

// Pre-allocated passive options objects to avoid per-addEventListener allocations.
// Created lazily after _VirtualDom_passiveSupported is known.
var _VirtualDom_passiveTrue = { passive: true };
var _VirtualDom_passiveFalse = { passive: false };



// ============================================================================
// SCOPED CSS (Styled Components)
//
// CSS facts are hashed into class names and injected as <style> rules.
// This enables pseudo-classes, media queries, and other CSS features that
// inline styles cannot express.
// ============================================================================


var _VirtualDom_cssRuleCache = {};  // cssText → className (deduplicates by full text, not hash)
var _VirtualDom_cssSheet = null;    // lazily created CSSStyleSheet

function _VirtualDom_getCssSheet()
{
	if (_VirtualDom_cssSheet) { return _VirtualDom_cssSheet; }

	var styleEl = _VirtualDom_doc.getElementById
		? _VirtualDom_doc.getElementById('canopy-styled')
		: null;

	if (!styleEl && _VirtualDom_doc.createElement)
	{
		styleEl = _VirtualDom_doc.createElement('style');
		styleEl.id = 'canopy-styled';
		var parent = _VirtualDom_doc.head || _VirtualDom_doc.documentElement;
		if (parent) { parent.appendChild(styleEl); }
	}

	// Only cache when we actually get a sheet — avoids permanently caching
	// null in SSR environments where the sheet becomes available later
	if (styleEl && styleEl.sheet)
	{
		_VirtualDom_cssSheet = styleEl.sheet;
	}

	return _VirtualDom_cssSheet;
}


/**
 * FNV-1a hash (32-bit) to generate stable, short class names from CSS text.
 * Uses codePointAt for correct Unicode handling (surrogate pairs, emoji).
 */
function _VirtualDom_hashCss(cssText)
{
	var hash = 0x811c9dc5;
	for (var i = 0; i < cssText.length;)
	{
		var cp = cssText.codePointAt(i);
		hash ^= cp;
		hash = (hash * 0x01000193) >>> 0;
		i += cp > 0xFFFF ? 2 : 1;
	}
	return '_c_' + hash.toString(36);
}


/**
 * Create a scoped CSS fact with pseudo-class/media query support.
 * Takes a Canopy linked list of { selector : String, declarations : String }
 * records. The declarations are hashed into a deterministic class name,
 * CSS rules are injected into a shared stylesheet, and the class is applied
 * to the element.
 *
 * Selectors starting with `@` (media/container queries) are wrapped around
 * the class selector. Other selectors are appended to `.className` directly
 * (e.g. `:hover` → `.className:hover`, ` .child` → `.className .child`).
 *
 * @canopy-type List { selector : String, declarations : String } -> Attribute msg
 * @name cssScoped
 */
function _VirtualDom_cssScoped(ruleList)
{
	// Collect rules from Canopy linked list into a JS array, and build
	// the hash input string in one pass
	var rules = [];
	var allText = '';
	for (var list = ruleList; list.b; list = list.b)
	{
		var rule = list.a;
		rules.push(rule);
		allText += rule.selector + '{' + rule.declarations + '}';
	}

	// Cache by full CSS text to prevent hash collisions from silently
	// dropping different CSS that hashes to the same class name
	var cached = _VirtualDom_cssRuleCache[allText];
	if (cached)
	{
		return { $: 'a__1_ATTR', __key: 'class', __value: cached };
	}

	var className = _VirtualDom_hashCss(allText);

	// Handle the (extremely rare) case where two different CSS texts produce
	// the same hash — append a disambiguating suffix
	var candidateName = className;
	var suffix = 0;
	while (_VirtualDom_cssRuleCache['__name__' + candidateName])
	{
		suffix++;
		candidateName = className + '_' + suffix;
	}
	className = candidateName;

	var sheet = _VirtualDom_getCssSheet();
	if (sheet)
	{
		for (var i = 0; i < rules.length; i++)
		{
			var selectorText = rules[i].selector;
			var cssRule;

			if (selectorText.charAt(0) === '@')
			{
				// @media / @container queries: wrap the class selector
				// e.g. "@media (max-width: 768px)" → "@media (...) { .cls { decls } }"
				cssRule = selectorText + ' { .' + className + ' { ' + rules[i].declarations + ' } }';
			}
			else
			{
				// Pseudo-class/element: append to class (e.g. ":hover" → ".cls:hover")
				// Nested selector: already has leading space (e.g. " .child" → ".cls .child")
				// Base: empty selector → just ".cls"
				cssRule = '.' + className + selectorText + ' { ' + rules[i].declarations + ' }';
			}

			try { sheet.insertRule(cssRule, sheet.cssRules.length); }
			catch (e) { /* invalid CSS — skip silently */ }
		}
	}

	_VirtualDom_cssRuleCache[allText] = className;
	_VirtualDom_cssRuleCache['__name__' + className] = true;

	return {
		$: 'a__1_ATTR',
		__key: 'class',
		__value: className
	};
}



// ============================================================================
// EVENT HANDLERS
//
// Creates a callback closure that: decodes the event, extracts the message,
// handles stopPropagation / preventDefault based on the handler type, and
// walks up the tagger chain to transform the message before dispatching.
// ============================================================================


function _VirtualDom_makeCallback(eventNode, initialHandler)
{
	function callback(event)
	{
		var handler = callback.__handler;
		var result = _Json_runHelp(handler.a, event);

		if (!_VirtualDom_isOk(result))
		{
			return;
		}

		var tag = _VirtualDom_toHandlerInt(handler);

		// 0 = Normal
		// 1 = MayStopPropagation
		// 2 = MayPreventDefault
		// 3 = Custom

		var value = result.a;
		var message = !tag ? value : tag < 3 ? value.a : value.message;
		var stopPropagation = tag == 1 ? value.b : tag == 3 && value.stopPropagation;

		stopPropagation && event.stopPropagation();
		(tag == 2 ? value.b : tag == 3 && value.preventDefault) && event.preventDefault();

		// eventNode is a function (sendToApp or wrapped sendToApp) — call directly.
		// No tagger chain walking needed; taggers are composed into eventNode
		// via _VirtualDom_eventTNode.
		callback.__eventNode(message, stopPropagation);
	}

	callback.__handler = initialHandler;
	callback.__eventNode = eventNode;

	return callback;
}

function _VirtualDom_equalEvents(x, y)
{
	return x.$ == y.$ && _Json_equality(x.a, y.a);
}



// ============================================================================
// DIFF (Legacy wrapper)
//
// Returns the new vnode directly. The actual diffing is done by
// _VirtualDom_applyPatches which performs combined diff+patch via tNodes.
// ============================================================================


function _VirtualDom_diff(x, y)
{
	return y;
}


// assumes the incoming arrays are the same length
function _VirtualDom_pairwiseRefEqual(as, bs)
{
	for (var i = 0; i < as.length; i++)
	{
		if (as[i] !== bs[i])
		{
			return false;
		}
	}

	return true;
}



// ============================================================================
// DIFF FACTS
// ============================================================================


function _VirtualDom_diffFacts(x, y, category)
{
	var diff;

	// look for changes and removals
	for (var xKey in x)
	{
		if (xKey === 'a__1_STYLE' || xKey === 'a__1_EVENT' || xKey === 'a__1_ATTR' || xKey === 'a__1_ATTR_NS')
		{
			var subDiff = _VirtualDom_diffFacts(x[xKey], y[xKey] || _VirtualDom_noFacts, xKey);
			if (subDiff)
			{
				diff = diff || new _VirtualDom_Facts();
				diff[xKey] = subDiff;
			}
			continue;
		}

		// remove if not in the new facts
		if (!(xKey in y))
		{
			diff = diff || new _VirtualDom_Facts();
			diff[xKey] =
				(category === 'a__1_STYLE')
					? ''
					:
				(category !== 'a__1_ATTR_NS')
					? undefined
					:
				{ __namespace: x[xKey].__namespace, __key: x[xKey].__key, __value: undefined };

			continue;
		}

		var xValue = x[xKey];
		var yValue = y[xKey];

		// reference equal, so don't worry about it
		if (xValue === yValue && xKey !== 'value' && xKey !== 'checked'
			|| category === 'a__1_EVENT' && _VirtualDom_equalEvents(xValue, yValue)
			|| category === 'a__1_ATTR_NS' && xValue.__namespace === yValue.__namespace && xValue.__value === yValue.__value)
		{
			continue;
		}

		diff = diff || new _VirtualDom_Facts();
		diff[xKey] = yValue;
	}

	// add new stuff
	for (var yKey in y)
	{
		if (!(yKey in x))
		{
			diff = diff || new _VirtualDom_Facts();
			diff[yKey] = y[yKey];
		}
	}

	return diff;
}



// ============================================================================
// APPLY PATCHES (Legacy wrapper)
//
// In the tNode architecture, _VirtualDom_diff returns the new vnode directly.
// _VirtualDom_applyPatches performs the combined diff+patch using the tNode
// tree stored on the root DOM node.
// ============================================================================


function _VirtualDom_applyPatches(rootDomNode, oldVirtualNode, newVirtualNode, eventNode)
{
	// newVirtualNode is what _VirtualDom_diff returned (just the new vnode)
	var tNode = _VirtualDom_treeMap.get(rootDomNode);

	if (!tNode)
	{
		// First call — no tNode exists yet (e.g., initial virtualize path).
		// Build a tNode from the existing DOM.
		tNode = _VirtualDom_buildTNode(rootDomNode, oldVirtualNode, eventNode);
	}

	var newTNode = _VirtualDom_updateTNode(tNode, oldVirtualNode, newVirtualNode, eventNode);
	var newDomNode = _VirtualDom_tNodeDomNode(newTNode);
	_VirtualDom_treeMap.set(newDomNode, newTNode);
	return newDomNode;
}


/**
 * Build a tNode tree from an existing DOM node and vnode, for the case
 * where we need to bootstrap the tNode tree from pre-existing DOM
 * (e.g., after _VirtualDom_virtualize).
 */
function _VirtualDom_buildTNode(domNode, vNode, eventNode)
{
	var tag = vNode.$;

	if (tag === __2_THUNK || tag === __2_BLOCK)
	{
		return _VirtualDom_buildTNode(domNode, _VirtualDom_forceThunk(vNode), eventNode);
	}

	if (tag === __2_TEXT)
	{
		return { __domNode: domNode };
	}

	if (tag === __2_TAGGER)
	{
		var eventTNode = _VirtualDom_eventTNode(vNode, eventNode);
		eventTNode.__child = _VirtualDom_buildTNode(domNode, _VirtualDom_untagged(vNode), eventTNode.__eventNode);
		return eventTNode;
	}

	if (tag === __2_CUSTOM)
	{
		return { __domNode: domNode };
	}

	// NODE or KEYED_NODE
	_VirtualDom_adopt(domNode, vNode);
	var kids = vNode.__kids;
	var childNodes = domNode.childNodes;
	var tNodeKids = new Array(kids.length);
	for (var i = 0; i < kids.length && i < childNodes.length; i++)
	{
		var kidVNode = tag === __2_NODE ? kids[i] : kids[i].b;
		tNodeKids[i] = _VirtualDom_buildTNode(childNodes[i], kidVNode, eventNode);
	}

	return { __domNode: domNode, __kids: tNodeKids };
}



// ============================================================================
// VIRTUALIZE
//
// Convert a real DOM node tree back into virtual DOM nodes. Used by the
// debugger to capture the current state of the DOM.
// ============================================================================


function _VirtualDom_virtualize(domNode)
{
	// TEXT NODES

	if (domNode.nodeType === 3)
	{
		return text(domNode.textContent);
	}


	// WEIRD NODES

	if (domNode.nodeType !== 1)
	{
		return text('');
	}


	// ELEMENT NODES

	var attrList = _List_Nil;
	var attrs = domNode.attributes;
	for (var i = attrs.length; i--; )
	{
		var attr = attrs[i];
		var name = attr.name;
		var value = attr.value;
		attrList = _List_Cons( A2(attribute, name, value), attrList );
	}

	var tag = domNode.tagName.toLowerCase();
	var kidList = _List_Nil;
	var kids = domNode.childNodes;

	for (var i = kids.length; i--; )
	{
		kidList = _List_Cons(_VirtualDom_virtualize(kids[i]), kidList);
	}
	return A3(node, tag, attrList, kidList);
}



// ============================================================================
// DEKEY
//
// Convert a keyed node into a regular node by stripping the keys from
// each child. Used during diffing when one tree uses keyed nodes and
// the other does not.
// ============================================================================


function _VirtualDom_dekey(keyedNode)
{
	var keyedKids = keyedNode.__kids;
	var len = keyedKids.length;
	var kids = new Array(len);
	for (var i = 0; i < len; i++)
	{
		kids[i] = keyedKids[i].b;
	}

	return {
		$: __2_NODE,
		__tag: keyedNode.__tag,
		__facts: keyedNode.__facts,
		__kids: kids,
		__namespace: keyedNode.__namespace
	};
}



// ============================================================================
// COMBINED DIFF + PATCH (tNode Architecture)
//
// Walk old vdom, new vdom, and the tNode tree simultaneously. The tNode tree
// stores DOM node references, eliminating all DOM walking. Changes are applied
// inline — no patch objects are allocated.
//
// This is immune to browser extensions (Grammarly, LastPass, 1Password, etc.)
// because we never traverse live DOM children to find our nodes.
// ============================================================================


/**
 * Render a new vdom tree into the DOM, replacing the old DOM node, and return
 * the new tNode. Used when a redraw is needed (type change, tag change, etc.).
 */
function _VirtualDom_redrawTNode(domNode, vNode, eventNode)
{
	var parentNode = domNode.parentNode;
	var newTNode = _VirtualDom_render(vNode, eventNode);
	var newDomNode = _VirtualDom_tNodeDomNode(newTNode);

	parentNode ? parentNode.replaceChild(newDomNode, domNode) : (_VirtualDom_lostKid = true);
	return newTNode;
}


// Page translators replace Text nodes by <font> elements, and other scripts
// remove nodes. A patch that touches such a node sets this flag; the parent
// then puts its children back (see _VirtualDom_replant).
var _VirtualDom_lostKid = false;


function _VirtualDom_isLost(domNode)
{
	var parent = domNode.parentNode;
	return !parent || parent.localName === 'font' && !_VirtualDom_treeFonts.has(parent);
}


/**
 * Put back children that something else took out of `domNode`, and remove the
 * <font> elements a translator left in their place. The page is translated
 * again by the translator when it sees the new text.
 */
function _VirtualDom_replant(domNode, tNodes)
{
	var anchor = null;
	for (var i = tNodes.length - 1; i >= 0; i--)
	{
		var kid = _VirtualDom_tNodeDomNode(tNodes[i]);
		if (_VirtualDom_isLost(kid))
		{
			var before = anchor ? anchor.previousSibling : domNode.lastChild;
			while (before && before.localName === 'font' && !_VirtualDom_treeFonts.has(before))
			{
				var next = before.previousSibling;
				domNode.removeChild(before);
				before = next;
			}
			domNode.insertBefore(kid, anchor);
		}
		anchor = _VirtualDom_within(domNode, kid) || anchor;
	}
}


/** The child of `domNode` that holds `kid` (which something may have wrapped). */
function _VirtualDom_within(domNode, kid)
{
	while (kid && kid.parentNode !== domNode) { kid = kid.parentNode; }
	return kid;
}


function _VirtualDom_replantIfLost(domNode, tNodes)
{
	if (_VirtualDom_lostKid)
	{
		_VirtualDom_lostKid = false;
		_VirtualDom_replant(domNode, tNodes);
	}
}


/** Before children are added, removed or moved: put back the lost ones. */
function _VirtualDom_replantLost(domNode, tNodes)
{
	for (var i = 0; i < tNodes.length; i++)
	{
		if (tNodes[i] && _VirtualDom_tNodeDomNode(tNodes[i]).parentNode !== domNode)
		{
			_VirtualDom_replant(domNode, tNodes);
			return;
		}
	}
}


function _VirtualDom_removeKid(tNode)
{
	var kid = _VirtualDom_tNodeDomNode(tNode);
	kid.parentNode && kid.parentNode.removeChild(kid);
}


/**
 * Remove all children. Setting textContent does it in one native call, but
 * would also take nodes that are not ours.
 */
function _VirtualDom_clearKids(domNode, tNodes)
{
	if (domNode.childNodes.length === tNodes.length) { domNode.textContent = ''; }
	for (var i = 0; i < tNodes.length; i++) { _VirtualDom_removeKid(tNodes[i]); }
}


/** Render vnodes from..to and insert them before `anchor`. */
function _VirtualDom_insertKids(domNode, anchor, kids, keyed, tNodes, from, to, eventNode)
{
	for (var i = from; i < to; i++)
	{
		tNodes[i] = _VirtualDom_render(keyed ? kids[i].b : kids[i], eventNode);
		domNode.insertBefore(_VirtualDom_tNodeDomNode(tNodes[i]), anchor);
	}
}


/**
 * Public API for the combined diff+patch. Called by browser.js as:
 *   domNode = _VirtualDom_update(domNode, currNode, nextNode, sendToApp);
 *
 * Looks up the tNode tree stored on the root DOM node, performs the combined
 * diff+patch, stores the updated tNode tree, and returns the (possibly new)
 * root DOM node.
 */
function _VirtualDom_update(domNode, x, y, eventNode)
{
	var tNode = _VirtualDom_treeMap.get(domNode);

	if (!tNode)
	{
		// First update — no tNode exists yet. Build from existing DOM.
		tNode = _VirtualDom_buildTNode(domNode, x, eventNode);
	}

	var newTNode = _VirtualDom_updateTNode(tNode, x, y, eventNode);
	var newDomNode = _VirtualDom_tNodeDomNode(newTNode);
	_VirtualDom_treeMap.set(newDomNode, newTNode);
	return newDomNode;
}


/**
 * Core recursive diff+patch. Takes the old tNode, old vnode, new vnode,
 * and eventNode. Returns the updated tNode (which may be a completely new
 * tNode if a redraw occurred).
 */
function _VirtualDom_updateTNode(tNode, x, y, eventNode)
{
	// Same reference — nothing to do
	if (x === y)
	{
		return tNode;
	}

	var xType = x.$;
	var yType = y.$;

	// Type mismatch — redraw, unless NODE↔KEYED_NODE which we can dekey
	if (xType !== yType)
	{
		if (xType === __2_NODE && yType === __2_KEYED_NODE)
		{
			y = _VirtualDom_dekey(y);
			yType = __2_NODE;
		}
		else if (xType === __2_KEYED_NODE && yType === __2_NODE)
		{
			x = _VirtualDom_dekey(x);
		}
		else
		{
			return _VirtualDom_redrawTNode(_VirtualDom_tNodeDomNode(tNode), y, eventNode);
		}
	}

	switch (yType)
	{
		case __2_TEXT:
			var domNode = tNode.__domNode;
			if (x.__text !== y.__text)
			{
				// virtualize turns comments into empty texts
				if (domNode.nodeType !== 3) { return _VirtualDom_redrawTNode(domNode, y, eventNode); }
				if (domNode.data !== y.__text) { domNode.data = y.__text; }
				if (_VirtualDom_isLost(domNode)) { _VirtualDom_lostKid = true; }
			}
			return tNode;

		case __2_BLOCK:
		case __2_THUNK:
			var xRefs = x.__refs;
			var yRefs = y.__refs;
			var i = xRefs.length;
			var same = i === yRefs.length;
			while (same && i--)
			{
				same = xRefs[i] === yRefs[i];
			}
			if (same)
			{
				y.__node = x.__node;
				// Even when the thunk is unchanged, the DOM may contain a
				// controlled input whose value was mutated by the user. Sync
				// live props (value, checked, selectedIndex) without a full
				// re-render so the model stays authoritative.
				_VirtualDom_quickVisit(y, tNode);
				return tNode;
			}
			return _VirtualDom_updateTNode(tNode, _VirtualDom_forceThunk(x), _VirtualDom_forceThunk(y), eventNode);

		case __2_TAGGER:
			var taggers = _VirtualDom_taggers(y);
			var send = tNode.__eventNode;
			if (send.__taggers.length !== taggers.length)
			{
				return _VirtualDom_redrawTNode(_VirtualDom_tNodeDomNode(tNode), y, eventNode);
			}
			send.__taggers = taggers;
			send.__parent = eventNode;
			tNode.__child = _VirtualDom_updateTNode(tNode.__child, _VirtualDom_untagged(x), _VirtualDom_untagged(y), send);
			return tNode;

		case __2_NODE:
			var domNode = tNode.__domNode;
			if (x.__tag !== y.__tag || x.__namespace !== y.__namespace)
			{
				return _VirtualDom_redrawTNode(domNode, y, eventNode);
			}

			// Short-circuit: skip diffFacts when facts are reference-equal.
			// A constant single attribute always has the same facts object.
			if (x.__facts !== y.__facts)
			{
				var factsDiff = _VirtualDom_diffFacts(x.__facts, y.__facts);
				if (factsDiff) { _VirtualDom_applyFacts(domNode, eventNode, factsDiff); }
			}

			var newKidTNodes = _VirtualDom_updateTNodeKids(_VirtualDom_kidHost(domNode, y.__tag), tNode.__kids, x.__kids, y.__kids, eventNode);
			tNode.__kids = newKidTNodes;
			// facts were applied before the kids; redo a select's value now
			if (x.__facts !== y.__facts) { _VirtualDom_syncSelect(domNode, y.__facts); }
			return tNode;

		case __2_KEYED_NODE:
			var domNode = tNode.__domNode;
			if (x.__tag !== y.__tag || x.__namespace !== y.__namespace)
			{
				return _VirtualDom_redrawTNode(domNode, y, eventNode);
			}

			if (x.__facts !== y.__facts)
			{
				var factsDiff = _VirtualDom_diffFacts(x.__facts, y.__facts);
				if (factsDiff) { _VirtualDom_applyFacts(domNode, eventNode, factsDiff); }
			}

			var newKidTNodes = _VirtualDom_updateTNodeKeyedKids(_VirtualDom_kidHost(domNode, y.__tag), tNode.__kids, x.__kids, y.__kids, eventNode);
			tNode.__kids = newKidTNodes;
			// facts were applied before the kids; redo a select's value now
			if (x.__facts !== y.__facts) { _VirtualDom_syncSelect(domNode, y.__facts); }
			return tNode;

		case __2_CUSTOM:
			var domNode = tNode.__domNode;
			if (x.__render !== y.__render)
			{
				return _VirtualDom_redrawTNode(domNode, y, eventNode);
			}

			var factsDiff = _VirtualDom_diffFacts(x.__facts, y.__facts);
			if (factsDiff) { _VirtualDom_applyFacts(domNode, eventNode, factsDiff); }

			var patch = y.__diff(x.__model, y.__model);
			if (patch) { patch(domNode); }
			return tNode;
	}

	return tNode;
}


/**
 * Update non-keyed children using tNode references. No DOM walking needed —
 * child DOM nodes are stored in tNode.__kids[i].__domNode.
 */
function _VirtualDom_updateTNodeKids(domNode, kidTNodes, xKids, yKids, eventNode)
{
	var xLen = xKids.length;
	var yLen = yKids.length;
	var minLen = xLen < yLen ? xLen : yLen;

	if (yLen === 0)
	{
		if (xLen > 0)
		{
			_VirtualDom_replantLost(domNode, kidTNodes);
			_VirtualDom_clearKids(domNode, kidTNodes);
		}
		return [];
	}

	if (xLen !== yLen) { _VirtualDom_replantLost(domNode, kidTNodes); }

	for (var i = 0; i < minLen; i++)
	{
		kidTNodes[i] = _VirtualDom_updateTNode(kidTNodes[i], xKids[i], yKids[i], eventNode);
	}
	_VirtualDom_replantIfLost(domNode, kidTNodes);

	for (var i = minLen; i < xLen; i++) { _VirtualDom_removeKid(kidTNodes[i]); }
	if (xLen > yLen) { kidTNodes.length = yLen; }

	// Not simply at the end: something else may have added nodes there.
	if (xLen < yLen)
	{
		_VirtualDom_insertKids(domNode, _VirtualDom_after(domNode, kidTNodes, xLen - 1), yKids, false, kidTNodes, xLen, yLen, eventNode);
	}

	return kidTNodes;
}


/** The first of kids i.. that is in `domNode`. */
function _VirtualDom_firstWithin(domNode, tNodes, i)
{
	var found = null;
	for (; !found && i < tNodes.length; i++) { found = _VirtualDom_within(domNode, _VirtualDom_tNodeDomNode(tNodes[i])); }
	return found;
}


/** The node that follows kid i, or null when new children go at the end. */
function _VirtualDom_after(domNode, tNodes, i)
{
	var last = i < 0 ? null : _VirtualDom_within(domNode, _VirtualDom_tNodeDomNode(tNodes[i]));
	return last ? last.nextSibling : null;
}


/**
 * Compute the set of indices in `arr` that form the Longest Increasing
 * Subsequence (LIS). Elements with value -1 (new nodes with no prior position)
 * are excluded. Returns a Set of positions in `arr` whose values are part of
 * the LIS — these elements are already in relative order and need not move.
 *
 * O(n log n) time, O(n) space. Uses patience-sort tails + parent backtracking.
 */
function _VirtualDom_lisIndices(arr)
{
	var n = arr.length;
	var tails = [];
	var tailIndices = [];
	var parent = new Int32Array(n).fill(-1);
	for (var i = 0; i < n; i++)
	{
		var val = arr[i];
		if (val < 0) { continue; }
		var lo = 0, hi = tails.length;
		while (lo < hi)
		{
			var mid = (lo + hi) >>> 1;
			tails[mid] < val ? (lo = mid + 1) : (hi = mid);
		}
		tails[lo] = val;
		tailIndices[lo] = i;
		parent[i] = lo > 0 ? tailIndices[lo - 1] : -1;
	}
	var result = new Uint8Array(n);
	var idx = tailIndices.length > 0 ? tailIndices[tailIndices.length - 1] : -1;
	while (idx >= 0)
	{
		result[idx] = 1;
		idx = parent[idx];
	}
	return result;
}


/**
 * Update keyed children. A kid keeps its DOM node as long as its key is in the
 * list, and a new key always gets a new DOM node: a changed key is how a view
 * asks for a fresh element, with no focus, scroll position or input state left
 * from the old one.
 *
 * Kids with equal keys at both ends are patched in place. What is left in the
 * middle is matched by key, in order for a key that occurs more than once, and
 * moved with as few DOM operations as possible.
 */
function _VirtualDom_updateTNodeKeyedKids(domNode, kidTNodes, xKids, yKids, eventNode)
{
	var xLen = xKids.length;
	var yLen = yKids.length;

	if (xLen === 0)
	{
		var created = new Array(yLen);
		_VirtualDom_insertKids(domNode, null, yKids, true, created, 0, yLen, eventNode);
		return created;
	}

	var start = 0;
	var end = 0;
	var minLen = xLen < yLen ? xLen : yLen;
	while (start < minLen && xKids[start].a === yKids[start].a) { start++; }

	// same keys in the same order
	if (start === xLen && start === yLen)
	{
		for (var i = 0; i < xLen; i++)
		{
			kidTNodes[i] = _VirtualDom_updateTNode(kidTNodes[i], xKids[i].b, yKids[i].b, eventNode);
		}
		_VirtualDom_replantIfLost(domNode, kidTNodes);
		return kidTNodes;
	}

	while (end < minLen - start && xKids[xLen - 1 - end].a === yKids[yLen - 1 - end].a) { end++; }
	var xEnd = xLen - end;
	var yEnd = yLen - end;

	_VirtualDom_replantLost(domNode, kidTNodes);

	var tNodes = new Array(yLen);
	for (var i = 0; i < start; i++)
	{
		tNodes[i] = _VirtualDom_updateTNode(kidTNodes[i], xKids[i].b, yKids[i].b, eventNode);
	}
	for (var i = 1; i <= end; i++)
	{
		tNodes[yLen - i] = _VirtualDom_updateTNode(kidTNodes[xLen - i], xKids[xLen - i].b, yKids[yLen - i].b, eventNode);
	}

	// `after` is the node behind the middle part; it can be a foreign one
	var after = end > 0
		? _VirtualDom_firstWithin(domNode, tNodes, yEnd)
		: _VirtualDom_after(domNode, kidTNodes, xLen - 1);

	// key → first unmatched old kid with that key; `next` links to the others
	var oldIndices = null;
	var matches = 0;
	if (start < xEnd && start < yEnd)
	{
		var first = new Map();
		var next = new Int32Array(xLen);
		for (var i = xEnd - 1; i >= start; i--)
		{
			var following = first.get(xKids[i].a);
			next[i] = following === undefined ? -1 : following;
			first.set(xKids[i].a, i);
		}

		oldIndices = new Int32Array(yEnd - start);
		for (var i = start; i < yEnd; i++)
		{
			var index = first.get(yKids[i].a);
			if (index === undefined || index < 0) { oldIndices[i - start] = -1; continue; }
			first.set(yKids[i].a, next[index]);
			oldIndices[i - start] = index;
			tNodes[i] = _VirtualDom_updateTNode(kidTNodes[index], xKids[index].b, yKids[i].b, eventNode);
			kidTNodes[index] = null;
			matches++;
		}
	}

	if (start + end + matches === 0)
	{
		_VirtualDom_clearKids(domNode, kidTNodes);
		_VirtualDom_insertKids(domNode, after, yKids, true, tNodes, 0, yLen, eventNode);
		return tNodes;
	}

	for (var i = start; i < xEnd; i++)
	{
		if (kidTNodes[i]) { _VirtualDom_removeKid(kidTNodes[i]); }
	}

	if (matches === 0)
	{
		if (start < yEnd) { _VirtualDom_insertKids(domNode, after, yKids, true, tNodes, start, yEnd, eventNode); }
	}
	else
	{
		_VirtualDom_placeKids(domNode, after, yKids, tNodes, start, yEnd, oldIndices, eventNode);
	}
	_VirtualDom_replantIfLost(domNode, tNodes);
	return tNodes;
}


/**
 * Put the kids start..end in order before `anchor`, working from the last one
 * to the first. Kids on the longest increasing subsequence stay where they
 * are, others are moved, and runs of new ones are rendered and inserted at
 * once.
 */
function _VirtualDom_placeKids(domNode, after, yKids, tNodes, start, end, oldIndices, eventNode)
{
	var stays = _VirtualDom_lisIndices(oldIndices);
	var i = end - 1;
	while (i >= start)
	{
		if (oldIndices[i - start] < 0)
		{
			var from = i;
			while (from > start && oldIndices[from - 1 - start] < 0) { from--; }
			_VirtualDom_insertKids(domNode, _VirtualDom_firstWithin(domNode, tNodes, i + 1) || after, yKids, true, tNodes, from, i + 1, eventNode);
			i = from;
		}
		else if (!stays[i - start])
		{
			_VirtualDom_moveKid(domNode, _VirtualDom_tNodeDomNode(tNodes[i]), _VirtualDom_firstWithin(domNode, tNodes, i + 1) || after);
		}
		i--;
	}
}


/**
 * moveBefore keeps focus, animations and iframes alive, but only works on a
 * node that is in the document.
 */
function _VirtualDom_moveKid(domNode, kid, anchor)
{
	domNode.moveBefore && kid.isConnected && kid.parentNode === domNode
		? domNode.moveBefore(kid, anchor)
		: domNode.insertBefore(kid, anchor);
}



// ============================================================================
// SSR HYDRATION
//
// Walk existing server-rendered DOM, attach data-canopy markers, and wire
// up event handlers without re-rendering. This enables server-side rendering
// without a full client re-render.
// ============================================================================


/**
 * Hydrate a server-rendered DOM tree by walking vdom and existing DOM in
 * parallel. Attaches markers, event handlers, and builds the tNode tree
 * needed for subsequent updates. Returns a tNode.
 *
 * @canopy-type DomNode -> Node msg -> (msg -> ()) -> DomNode
 * @name hydrate
 */
function _VirtualDom_hydrate(domNode, vNode, eventNode)
{
	var tNode = _VirtualDom_hydrateHelp(domNode, vNode, eventNode);
	var rootDom = _VirtualDom_tNodeDomNode(tNode);
	_VirtualDom_treeMap.set(rootDom, tNode);
	return rootDom;
}


function _VirtualDom_hydrateHelp(domNode, vNode, eventNode)
{
	var tag = vNode.$;

	if (tag === __2_THUNK || tag === __2_BLOCK)
	{
		return _VirtualDom_hydrateHelp(domNode, _VirtualDom_forceThunk(vNode), eventNode);
	}

	if (tag === __2_TEXT)
	{
		if (domNode.data !== vNode.__text) { domNode.data = vNode.__text; }
		return { __domNode: domNode };
	}

	if (tag === __2_TAGGER)
	{
		var eventTNode = _VirtualDom_eventTNode(vNode, eventNode);
		eventTNode.__child = _VirtualDom_hydrateHelp(domNode, _VirtualDom_untagged(vNode), eventTNode.__eventNode);
		return eventTNode;
	}

	if (tag === __2_CUSTOM)
	{
		_VirtualDom_applyFacts(domNode, eventNode, vNode.__facts);
		return { __domNode: domNode };
	}

	// NODE or KEYED_NODE
	_VirtualDom_adopt(domNode, vNode);

	// Apply only events (styles/attrs are already in the server-rendered HTML)
	var facts = vNode.__facts;
	if (facts['a__1_EVENT'])
	{
		_VirtualDom_applyEvents(domNode, eventNode, facts['a__1_EVENT']);
	}

	// Recurse into children
	var kids = vNode.__kids;
	var host = _VirtualDom_kidHost(domNode, vNode.__tag);
	var childNodes = host.childNodes;
	var isKeyed = tag === __2_KEYED_NODE;
	var tNodeKids = new Array(kids.length);

	for (var i = 0, j = 0; i < kids.length && j < childNodes.length; i++, j++)
	{
		var kidVNode = isKeyed ? kids[i].b : kids[i];
		// Server HTML has no node for an empty text, also when it is not the
		// last kid: `div [] [ text "", b [] [ text "x" ] ]` arrives as
		// `<div><b>x</b></div>`, and next to other text the parser merges
		// `"" ++ "a"` into one Text node "a" that belongs to the next kid.
		// Pairing the empty text with that node shifts every later kid by one,
		// so give it its own empty Text node. childNodes is live: childNodes[j]
		// is then the new node.
		var kidText = _VirtualDom_textVNode(kidVNode);
		if (kidText && (childNodes[j].nodeType !== 3 || (kidText.__text === '' && childNodes[j].data !== '')))
		{
			host.insertBefore(_VirtualDom_doc.createTextNode(''), childNodes[j]);
		}
		// Neighbouring texts arrive as one Text node: the rest of it belongs to
		// the next kid.
		else if (kidText && i + 1 < kids.length
			&& childNodes[j].length > kidText.__text.length && childNodes[j].data.indexOf(kidText.__text) === 0)
		{
			childNodes[j].splitText(kidText.__text.length);
		}
		tNodeKids[i] = _VirtualDom_hydrateHelp(childNodes[j], kidVNode, eventNode);
	}

	// Server HTML has no node for an empty text (`<span></span>` for
	// `span [] [ text "" ]`). Render whatever the markup is missing so every
	// tNode kid holds a real DOM node; a hole here crashed the first patch.
	for (; i < kids.length; i++)
	{
		var missing = _VirtualDom_render(isKeyed ? kids[i].b : kids[i], eventNode);
		tNodeKids[i] = missing;
		host.appendChild(_VirtualDom_tNodeDomNode(missing));
	}

	return { __domNode: domNode, __kids: tNodeKids };
}


/**
 * The TEXT vNode that vNode renders to (looking through lazy, block and
 * tagger wrappers), or null when it renders anything else. Hydration uses it
 * to spot empty texts the server markup has no node for.
 */
function _VirtualDom_textVNode(vNode)
{
	for (;;)
	{
		var tag = vNode.$;
		if (tag === __2_TEXT) { return vNode; }
		if (tag === __2_THUNK || tag === __2_BLOCK) { vNode = _VirtualDom_forceThunk(vNode); }
		else if (tag === __2_TAGGER) { vNode = vNode.__node; }
		else { return null; }
	}
}
