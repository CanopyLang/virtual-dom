// FFI helper for Test.ElmIssues: shows a list of views in the real DOM, one
// after the other, under the control of a test script.

/**
 * Render the first view and run `script`, the body of a JavaScript function
 * that returns a string. It can use:
 *
 *   show(i)     patch the DOM to view number i
 *   root()      the DOM node of the view
 *   $(css)      the first match in the view
 *   msgs        the messages sent so far
 *   fire(el, t) dispatch a bubbling event of type t
 *   box         the element the view is in
 *
 * @canopy-type List (VirtualDom.Node String) -> String -> String
 * @name play
 */
function play(views, script) {
    var nodes = [];
    for (; views.b; views = views.b) { nodes.push(views.a); }

    var msgs = [];
    var send = function(msg) { msgs.push(msg); };
    var box = document.createElement('div');
    document.body.appendChild(box);

    var tNode = _VirtualDom_render(nodes[0], send);
    var current = 0;
    box.appendChild(_VirtualDom_tNodeDomNode(tNode));

    var show = function(i) {
        tNode = _VirtualDom_updateTNode(tNode, nodes[current], nodes[i], send);
        current = i;
    };
    var root = function() { return _VirtualDom_tNodeDomNode(tNode); };
    var find = function(css) { return root().querySelector(css); };
    var fire = function(el, type) { el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true })); };

    try { return String(new Function('show', 'root', '$', 'msgs', 'fire', 'box', script)(show, root, find, msgs, fire, box)); }
    catch (e) { return 'threw ' + e; }
    finally { box.remove(); }
}


/**
 * Hydrate server-rendered HTML with the first view; `script` as for `play`.
 *
 * @canopy-type String -> List (VirtualDom.Node String) -> String -> String
 * @name playHydrated
 */
function playHydrated(html, views, script) {
    var box = document.createElement('div');
    box.innerHTML = html;
    var msgs = [];
    var send = function(msg) { msgs.push(msg); };
    var nodes = [];
    for (; views.b; views = views.b) { nodes.push(views.a); }
    try {
        var dom = _VirtualDom_hydrate(box.firstChild, nodes[0], send);
        var current = 0;
        var show = function(i) { dom = _VirtualDom_update(dom, nodes[current], nodes[i], send); current = i; };
        return String(new Function('show', 'box', 'msgs', script)(show, box, msgs));
    } catch (e) { return 'threw ' + e; }
}
