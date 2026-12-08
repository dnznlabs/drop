// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test, Vm} from "forge-std/Test.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {App} from "../src/App.sol";
import {LibString} from "solady/utils/LibString.sol";
import {SSTORE2} from "solady/utils/SSTORE2.sol";

contract AppTest is Test {
    /// @dev ERC-6944's `resolveMode` value, as `App.resolveMode()` returns it. Declared rather
    ///      than written `bytes32("5219")` inline: the literal converts implicitly here, which is the
    ///      same conversion without the explicit cast `unsafe-typecast` flags.
    bytes32 internal constant RESOLVE_MODE = "5219";

    App app;
    address owner = makeAddr("owner");

    function setUp() public {
        app = new App(owner, "v0.1");
    }

    /// @dev Appends one chunk the way the upload does: written outside `App` with `SSTORE2.write`,
    ///      then the whole list handed to `setChunks` with the flag unchanged. Pranks as the owner
    ///      unless the caller already holds a `startPrank`.
    function _add(bytes memory data) internal returns (address ptr) {
        ptr = SSTORE2.write(data);
        uint256 n = app.chunkCount();
        address[] memory ptrs = new address[](n + 1);
        for (uint256 i; i < n; ++i) {
            ptrs[i] = app.chunks(i);
        }
        ptrs[n] = ptr;
        bool gz = app.gzipped();
        (VmSafe.CallerMode mode,,) = vm.readCallers();
        if (mode == VmSafe.CallerMode.None) vm.prank(owner);
        app.setChunks(ptrs, gz);
    }

    /// @dev `_add` for the widget's list.
    function _addWidget(bytes memory data) internal returns (address ptr) {
        ptr = SSTORE2.write(data);
        uint256 n = app.widgetChunkCount();
        address[] memory ptrs = new address[](n + 1);
        for (uint256 i; i < n; ++i) {
            ptrs[i] = app.widgetChunks(i);
        }
        ptrs[n] = ptr;
        (VmSafe.CallerMode mode,,) = vm.readCallers();
        if (mode == VmSafe.CallerMode.None) vm.prank(owner);
        app.setWidgetChunks(ptrs);
    }

    function test_rawChunksConcat() public {
        vm.startPrank(owner);
        _add("<!DOCTYPE html><p>d");
        _add("oc</p>");
        vm.stopPrank();
        assertEq(app.html(), "<!DOCTYPE html><p>doc</p>");
        assertEq(app.chunkCount(), 2);
    }

    /// @dev Pins the whole bootstrap, not a substring of it. Every byte of it is load-bearing: the
    ///      `DOMParser` swap keeps an extension wallet's content-script relay alive where `document.open()`
    ///      killed it, and the script re-creation after it is what makes the inflated document's own
    ///      scripts run. Both are silent when broken — the page renders either way — so nothing but a
    ///      byte comparison catches a drift here. A deliberate change to `html()` updates this literal.
    function test_gzipBootstrap() public {
        vm.startPrank(owner);
        address p = _add(hex"1f8b0800");
        address[] memory ptrs = new address[](1);
        ptrs[0] = p;
        app.setChunks(ptrs, true);
        vm.stopPrank();
        string memory h = app.html();
        assertEq(
            h,
            string.concat(
                '<!DOCTYPE html><html><head><meta charset="utf-8"><title>app</title></head><body><script>',
                '(async()=>{const b=atob("H4sIAA==");', // base64 of 1f8b0800
                "const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);",
                "const t=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();",
                "const d=new DOMParser().parseFromString(t,'text/html');",
                "document.replaceChild(document.importNode(d.documentElement,true),document.documentElement);",
                "for(const s of[...document.querySelectorAll('script')]){const n=document.createElement('script');",
                "for(const a of s.attributes)n.setAttribute(a.name,a.value);",
                "n.textContent=s.textContent;s.replaceWith(n);}})();",
                "</script></body></html>"
            )
        );
        assertEq(bytes(h).length, 685); // 677-byte wrapper around 8 base64 bytes
        assertFalse(LibString.contains(h, "document.open("));
    }

    /// @dev `gzipped` false is the other half of the branch and shares no code with the bootstrap:
    ///      the chunks come back verbatim, so nothing can wrap or escape them.
    function test_uncompressedBranchEmitsNoBootstrap() public {
        _add("<!DOCTYPE html><p>x</p>");
        string memory h = app.html();
        assertEq(h, "<!DOCTYPE html><p>x</p>");
        assertFalse(LibString.contains(h, "DecompressionStream"));
        assertFalse(LibString.contains(h, "DOMParser"));
    }

    function test_requestRoot() public {
        _add("<p>x</p>");
        string[] memory res = new string[](0);
        App.KeyValue[] memory params = new App.KeyValue[](0);
        (uint16 code, string memory body, App.KeyValue[] memory hdr) = app.request(res, params);
        assertEq(code, 200);
        assertEq(body, "<p>x</p>");
        assertEq(hdr[0].key, "Content-Type");
        res = new string[](1);
        res[0] = "index.html";
        (code,,) = app.request(res, params);
        assertEq(code, 200);
        res[0] = "nope";
        (code,,) = app.request(res, params);
        assertEq(code, 404);
        assertEq(app.resolveMode(), RESOLVE_MODE);
    }

    function test_lock() public {
        vm.startPrank(owner);
        _add("a");
        app.lock();
        vm.expectRevert(App.Locked.selector);
        app.setVersion("v0.2");
        vm.stopPrank();
        assertEq(app.version(), "v0.1");
    }

    /// @dev The pointer is a real chunk, so the caller is the only thing the call can fail on.
    function test_onlyOwner() public {
        address[] memory ptrs = new address[](1);
        ptrs[0] = SSTORE2.write("a");
        vm.expectRevert();
        app.setChunks(ptrs, false);
        vm.expectRevert();
        app.setWidgetChunks(ptrs);
    }

    /// @dev `setChunks` takes its pointers from calldata, so a codeless address is reachable by an
    ///      owner mistake. It has to be rejected before it is stored: `SSTORE2.read` masks
    ///      `extcodesize(ptr) - 1` to five bytes, so reading one expands memory past any block gas
    ///      limit and `html()` becomes uncallable for everyone. The error carries the address.
    function test_setChunksRejectsCodelessPointer() public {
        address codeless = makeAddr("codeless");
        assertEq(codeless.code.length, 0);
        address[] memory ptrs = new address[](1);
        ptrs[0] = codeless;
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.CodelessChunk.selector, codeless));
        app.setChunks(ptrs, false);
    }

    /// @dev A codeless pointer anywhere in the list, not just at index 0 — the guard is inside the
    ///      push loop, and a check that only read `ptrs[0]` would pass the test above unchanged.
    function test_setChunksRejectsCodelessPointerAmongValidOnes() public {
        vm.startPrank(owner);
        address good = _add("<p>x</p>");
        address codeless = makeAddr("codeless2");
        address[] memory ptrs = new address[](3);
        ptrs[0] = good;
        ptrs[1] = codeless;
        ptrs[2] = good;
        vm.expectRevert(abi.encodeWithSelector(App.CodelessChunk.selector, codeless));
        app.setChunks(ptrs, false);
        vm.stopPrank();
        // The reverted call left the list it would have replaced intact.
        assertEq(app.chunkCount(), 1);
        assertEq(app.html(), "<p>x</p>");
    }

    /// @dev The pointer that has code and still is not a chunk: an EIP-7702 delegation designator,
    ///      `0xef0100‖address`. `code.length` is 23, so the old guard admitted it, and the key holder
    ///      can re-point or clear it afterwards. Etched here rather than signed so the shape is the
    ///      subject; `test_lockRejectsRealDelegation` does it with the chain's own designator.
    function test_setChunksRejectsDelegationDesignator() public {
        address p = makeAddr("designator");
        vm.etch(p, abi.encodePacked(hex"ef0100", address(app)));
        assertEq(p.code.length, 23);
        address[] memory ptrs = new address[](1);
        ptrs[0] = p;
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.ForeignChunk.selector, p));
        app.setChunks(ptrs, false);
    }

    /// @dev A deployed contract is not a chunk either. `SSTORE2.read` copies from offset 1 and reports
    ///      `extcodesize - 1`, so any pointer whose byte 0 is not the `STOP` the library prefixes would
    ///      be served shifted by one byte and a byte short. Rejecting it is the same check, and this is
    ///      the case that needs no cheatcode at all: today's code accepts `address(app)`.
    function test_setChunksRejectsNonChunkContract() public {
        assertGt(address(app).code.length, 0);
        address[] memory ptrs = new address[](1);
        ptrs[0] = address(app);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.ForeignChunk.selector, address(app)));
        app.setChunks(ptrs, false);
    }

    /// @dev `setChunks([])` is indistinguishable from a mistake, and `html()` would return an empty
    ///      document. Rejected at both doors, not only at `lock()`.
    function test_setChunksRejectsEmptyList() public {
        address[] memory ptrs = new address[](0);
        vm.prank(owner);
        vm.expectRevert(App.EmptyDocument.selector);
        app.setChunks(ptrs, false);
    }

    /// @dev The positive control for both `setChunks` guards: a well-formed pointer list still goes
    ///      through, and the document it produces is byte-identical to the one served before the
    ///      pointers were re-set. Without this, a guard that rejected everything would
    ///      pass every test above.
    function test_setChunksAcceptsValidPointers() public {
        vm.startPrank(owner);
        address a = _add("<!DOCTYPE html><p>d");
        address b = _add("oc</p>");
        string memory docBefore = app.html();
        address[] memory ptrs = new address[](2);
        ptrs[0] = a;
        ptrs[1] = b;
        app.setChunks(ptrs, false);
        vm.stopPrank();
        assertEq(app.chunkCount(), 2);
        assertEq(app.html(), docBefore);
        assertEq(app.html(), "<!DOCTYPE html><p>doc</p>");
    }

    /// @dev `lock()` is the door that makes a mistake permanent, so it re-checks its subject rather
    ///      than trusting the `setChunks` guard. The state is unreachable through `setChunks` now, so it is planted with
    ///      `vm.etch`: that is what an unreachable guard is for, and the test says so out loud.
    function test_lockRejectsCodelessPointer() public {
        vm.startPrank(owner);
        address ptr = _add("<p>x</p>");
        assertGt(ptr.code.length, 0);
        vm.etch(ptr, "");
        assertEq(ptr.code.length, 0);
        vm.expectRevert(abi.encodeWithSelector(App.CodelessChunk.selector, ptr));
        app.lock();
        vm.stopPrank();
        assertFalse(app.locked());
    }

    /// @dev The finding itself, at the door it is about: a real chunk is stored, then the pointer is
    ///      re-pointed to a delegation designator before the lock. `lock()` must refuse it, because a
    ///      lock over a pointer whose bytes the key holder still controls is not a lock. Same shape as
    ///      `test_lockRejectsCodelessPointer`, one step less destructive — the pointer still has code.
    function test_lockRejectsDelegationDesignator() public {
        vm.startPrank(owner);
        address ptr = _add("<p>x</p>");
        assertGt(ptr.code.length, 0);
        vm.etch(ptr, abi.encodePacked(hex"ef0100", address(app)));
        assertEq(ptr.code.length, 23);
        vm.expectRevert(abi.encodeWithSelector(App.ForeignChunk.selector, ptr));
        app.lock();
        vm.stopPrank();
        assertFalse(app.locked());
    }

    /// @dev F11 as leg 2 stated it, with the chain's own designator rather than an etched one: a fresh
    ///      key signs an EIP-7702 authorization, the delegation is attached, and the resulting account
    ///      is offered as a chunk. Before this PR `setChunks` and then `lock()` both succeeded on it
    ///      (m03-t07 step 1). `vm.etch` proves the byte check; this proves the byte it checks is the
    ///      one a real delegation actually puts on chain.
    function test_lockRejectsRealDelegation() public {
        (address acct, uint256 pk) = makeAddrAndKey("delegated");
        Vm.SignedDelegation memory d = vm.signDelegation(address(app), pk);
        vm.attachDelegation(d);
        assertEq(acct.code, abi.encodePacked(hex"ef0100", address(app)));
        address[] memory ptrs = new address[](1);
        ptrs[0] = acct;
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.ForeignChunk.selector, acct));
        app.setChunks(ptrs, false);
        assertFalse(app.locked());
    }

    /// @dev An empty write is a chunk of the `STOP` prefix and nothing else. A document of them is
    ///      empty, so neither door takes one. The list is left as it was.
    function test_bothDoorsRejectAnEmptyChunk() public {
        address empty = SSTORE2.write("");
        assertEq(empty.code.length, 1);
        address[] memory ptrs = new address[](1);
        ptrs[0] = empty;
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.EmptyChunk.selector, empty));
        app.setChunks(ptrs, false);
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.EmptyChunk.selector, empty));
        app.setWidgetChunks(ptrs);

        address ptr = _add("<p>x</p>");
        vm.etch(ptr, hex"00");
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.EmptyChunk.selector, ptr));
        app.lock();
        assertFalse(app.locked());
    }

    /// @dev The same door over the widget's list: `lock()` re-checks both.
    function test_lockRejectsAnEmptyWidgetChunk() public {
        _add("<p>x</p>");
        address w = _addWidget("(function(){})();");
        vm.etch(w, hex"00");
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.EmptyChunk.selector, w));
        app.lock();
        assertFalse(app.locked());
    }

    /// @dev The one-byte chunk is the smallest the guard must still admit: it is not off by one.
    function test_aOneByteChunkIsADocument() public {
        _add("a");
        vm.prank(owner);
        app.lock();
        assertEq(app.html(), "a");
    }

    /// @dev Locking a document with no chunks at all freezes `html()` returning "" forever.
    function test_lockRejectsEmptyDocument() public {
        assertEq(app.chunkCount(), 0);
        vm.prank(owner);
        vm.expectRevert(App.EmptyDocument.selector);
        app.lock();
        assertFalse(app.locked());
    }

    /// @dev The positive control for the `lock()` precondition: a readable document still locks, and
    ///      `html()` is unchanged across the lock.
    function test_lockAcceptsReadableDocument() public {
        vm.startPrank(owner);
        _add("<p>x</p>");
        string memory docBefore = app.html();
        app.lock();
        vm.stopPrank();
        assertTrue(app.locked());
        assertEq(app.html(), docBefore);
        assertEq(app.html(), "<p>x</p>");
    }

    /// @dev The second resource through the ERC-5219 door: the chunks concatenate the same way the
    ///      dapp's do, and the header is the one a `<script src>` needs. A gateway that served the
    ///      widget as text/html would make the script tag inert, so the value is pinned whole.
    function test_requestWidget() public {
        vm.startPrank(owner);
        _add("<p>x</p>");
        _addWidget("(function(){");
        _addWidget("})();");
        vm.stopPrank();
        assertEq(app.widget(), "(function(){})();");
        assertEq(app.widgetChunkCount(), 2);
        string[] memory res = new string[](1);
        res[0] = "widget.js";
        App.KeyValue[] memory params = new App.KeyValue[](0);
        (uint16 code, string memory body, App.KeyValue[] memory hdr) = app.request(res, params);
        assertEq(code, 200);
        assertEq(body, "(function(){})();");
        assertEq(hdr.length, 1);
        assertEq(hdr[0].key, "Content-Type");
        assertEq(hdr[0].value, "application/javascript; charset=utf-8");
    }

    /// @dev An `App` with the dapp and no widget is a complete site, not a half-deployed one: the
    ///      widget path is a plain 404 and the root is untouched. This is the state every deploy
    ///      passes through between `setChunks` and `setWidgetChunks`.
    function test_requestWidgetAbsent() public {
        _add("<p>x</p>");
        assertEq(app.widgetChunkCount(), 0);
        string[] memory res = new string[](1);
        res[0] = "widget.js";
        App.KeyValue[] memory params = new App.KeyValue[](0);
        (uint16 code, string memory body, App.KeyValue[] memory hdr) = app.request(res, params);
        assertEq(code, 404);
        assertEq(body, "");
        assertEq(hdr.length, 0);
        res = new string[](0);
        (code, body,) = app.request(res, params);
        assertEq(code, 200);
        assertEq(body, "<p>x</p>");
    }

    /// @dev The gzip flag belongs to the dapp alone. A `<script src="widget.js">` cannot run an HTML
    ///      document that inflates itself, so the widget has to come back byte-for-byte even when the
    ///      dapp beside it is wrapped — the one configuration where a shared code path would show.
    function test_widgetIsNeverWrapped() public {
        vm.startPrank(owner);
        address p = _add(hex"1f8b0800");
        address[] memory ptrs = new address[](1);
        ptrs[0] = p;
        app.setChunks(ptrs, true);
        _addWidget("(function(){'use strict'})();");
        vm.stopPrank();
        assertTrue(app.gzipped());
        assertTrue(LibString.contains(app.html(), "DecompressionStream"));
        string memory w = app.widget();
        assertEq(w, "(function(){'use strict'})();");
        assertFalse(LibString.contains(w, "DecompressionStream"));
        assertFalse(LibString.contains(w, "DOMParser"));
        string[] memory res = new string[](1);
        res[0] = "widget.js";
        (, string memory body,) = app.request(res, new App.KeyValue[](0));
        assertEq(body, w);
    }

    /// @dev `lock()` is one door over two lists: whatever it freezes for the dapp it freezes for the
    ///      widget, or a locked `App` would still be rewritable through the second resource.
    function test_lockCoversWidget() public {
        vm.startPrank(owner);
        address w = _addWidget("(function(){})();");
        _add("<p>x</p>");
        app.lock();
        address[] memory ptrs = new address[](1);
        ptrs[0] = w;
        vm.expectRevert(App.Locked.selector);
        app.setWidgetChunks(ptrs);
        vm.stopPrank();
        assertEq(app.widgetChunkCount(), 1);
    }

    /// @dev The same unreachable state `test_lockRejectsCodelessPointer` plants for the dapp, planted
    ///      in the widget list: `lock()` re-reads both, so a codeless widget pointer stops the one-way
    ///      door rather than being frozen behind it. `vm.etch` is the only way in.
    function test_lockRejectsCodelessWidgetPointer() public {
        vm.startPrank(owner);
        _add("<p>x</p>");
        address ptr = _addWidget("(function(){})();");
        assertGt(ptr.code.length, 0);
        vm.etch(ptr, "");
        assertEq(ptr.code.length, 0);
        vm.expectRevert(abi.encodeWithSelector(App.CodelessChunk.selector, ptr));
        app.lock();
        vm.stopPrank();
        assertFalse(app.locked());
    }

    /// @dev The widget is optional, so `EmptyDocument` stays a question about the dapp. Without this
    ///      the natural reading of "lock checks both lists" would make every widgetless deploy
    ///      unlockable, and nothing above would fail.
    function test_lockAcceptsDappWithoutWidget() public {
        vm.startPrank(owner);
        _add("<p>x</p>");
        assertEq(app.widgetChunkCount(), 0);
        app.lock();
        vm.stopPrank();
        assertTrue(app.locked());
        assertEq(app.html(), "<p>x</p>");
        assertEq(app.widget(), "");
    }

    /// @dev `setWidgetChunks` takes its pointers from calldata, so the `SSTORE2.read` memory blow-up
    ///      `test_setChunksRejectsCodelessPointer` describes is reachable here too — through
    ///      `widget()` and the widget.js route instead of `html()`.
    function test_setWidgetChunksRejectsCodelessPointer() public {
        address codeless = makeAddr("codelessWidget");
        assertEq(codeless.code.length, 0);
        address[] memory ptrs = new address[](1);
        ptrs[0] = codeless;
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.CodelessChunk.selector, codeless));
        app.setWidgetChunks(ptrs);
    }

    /// @dev The designator reaches the widget list through the same calldata door, and `widget()` is
    ///      served to a `<script src>` through a gateway — so the bytes a locked `App` promises for
    ///      widget.js have to be as frozen as the dapp's.
    function test_setWidgetChunksRejectsDelegationDesignator() public {
        address p = makeAddr("widgetDesignator");
        vm.etch(p, abi.encodePacked(hex"ef0100", address(app)));
        assertEq(p.code.length, 23);
        address[] memory ptrs = new address[](1);
        ptrs[0] = p;
        vm.prank(owner);
        vm.expectRevert(abi.encodeWithSelector(App.ForeignChunk.selector, p));
        app.setWidgetChunks(ptrs);
    }

    /// @dev An empty list is a mistake rather than a way to remove the widget: the widget is dropped
    ///      by never uploading one, which `test_requestWidgetAbsent` pins, not by emptying the list.
    function test_setWidgetChunksRejectsEmptyList() public {
        address[] memory ptrs = new address[](0);
        vm.prank(owner);
        vm.expectRevert(App.EmptyDocument.selector);
        app.setWidgetChunks(ptrs);
    }

    /// @dev The positive control for both `setWidgetChunks` guards: a well-formed list goes through
    ///      and the widget it produces is byte-identical to the one served before the pointers
    ///      were re-set. Without it a guard that rejected everything would pass the two above.
    function test_setWidgetChunksAcceptsValidPointers() public {
        vm.startPrank(owner);
        address a = _addWidget("(function(){");
        address b = _addWidget("})();");
        string memory widgetBefore = app.widget();
        address[] memory ptrs = new address[](2);
        ptrs[0] = a;
        ptrs[1] = b;
        app.setWidgetChunks(ptrs);
        vm.stopPrank();
        assertEq(app.widgetChunkCount(), 2);
        assertEq(app.widget(), widgetBefore);
        assertEq(app.widget(), "(function(){})();");
    }

    // ---------------------------------------------------------------------------------------------
    // The mutation campaign's survivors (m05-t01b, decision 56). Each of these pins a behaviour a
    // document promises and the suite did not assert: `slither-mutate` removed it and nothing went
    // red. `SECURITY.md` § Mutation carries the campaign's figures and the survivors that got a
    // one-line reason instead of a test.
    // ---------------------------------------------------------------------------------------------

    /// @notice `setChunks` after `lock()` reverts. `test_lock` pinned that door for
    /// `setVersion`, and `test_lockCoversWidget` for the widget pair, but not for `setChunks` — the
    /// one mutator that can replace the whole document in a single call.
    /// @dev Found by the m05-t01b mutation campaign: forcing `setChunks`'s `locked` to `false`
    /// (`[MIA] Line 121`) survived the whole suite. Three of the five one-way doors were pinned and
    /// two were not. The assertion is on the document as well as the revert: a lock that refuses the
    /// call but has already cleared `chunks` would keep the error and lose the promise.
    function test_setChunksRevertsWhenLocked() public {
        // Arrange — a locked App whose document is readable, which is what `lock()` guarantees.
        vm.startPrank(owner);
        address kept = _add("<!DOCTYPE html><p>locked</p>");
        app.lock();
        assertTrue(app.locked());
        // A pointer that is itself valid, so the lock is the only thing the call can fail on.
        address[] memory ptrs = new address[](1);
        ptrs[0] = kept;

        // Act / assert
        vm.expectRevert(App.Locked.selector);
        app.setChunks(ptrs, true);
        vm.stopPrank();

        // The document the lock froze is still the document, and still unwrapped.
        assertEq(app.chunkCount(), 1);
        assertEq(app.html(), "<!DOCTYPE html><p>locked</p>");
        assertFalse(app.gzipped(), "a refused setChunks did not take the gzip flag with it");
    }

    /// @notice `setVersion` sets the version and logs it. The suite asserted only that it reverts
    /// once locked, so every assertion it had was about the function failing.
    /// @dev Found by the m05-t01b campaign with three survivors on one function: `version = v`
    /// (`[RR] Line 155`) and `emit VersionSet(v)` (`[RR] Line 156`) both replaced by `revert()`, and
    /// `setVersion`'s `locked` forced to `true` (`[MIA] Line 154`) so it always reverts. All three
    /// live under `test_lock`, which expects a revert and gets one. Nothing called `setVersion`
    /// successfully, so the function was pinned exclusively from its failing side.
    function test_setVersionSetsAndEmits() public {
        // Arrange
        assertEq(app.version(), "v0.1", "the constructor's value");

        // Act / assert
        vm.expectEmit(false, false, false, true, address(app));
        emit App.VersionSet("v0.2");
        vm.prank(owner);
        app.setVersion("v0.2");

        assertEq(app.version(), "v0.2");
    }

    /// @notice A multi-segment path ending at the widget is a 404, not the widget. `request` serves
    /// `widget.js` only as a whole one-element resource.
    /// @dev Found by the m05-t01b campaign: `resource.length == 1` relaxed to `>= 1`
    /// (`[ROR] Line 102`) survived, because nothing asked for the widget under a longer path. The
    /// `<= 1` mutant on the same line is `equivalent` — `:95` has already returned for length 0 —
    /// which is why only this side gets a test.
    function test_multiSegmentWidgetPathIs404() public {
        // Arrange — a widget that really is servable at its own one-element path.
        vm.startPrank(owner);
        _add("<p>x</p>");
        _addWidget("(function(){})();");
        vm.stopPrank();
        App.KeyValue[] memory params = new App.KeyValue[](0);
        string[] memory one = new string[](1);
        one[0] = "widget.js";
        (uint16 served,,) = app.request(one, params);
        assertEq(served, 200, "the control: the widget is reachable at its own path");

        // Act / assert — the same last segment under a longer path answers like any unknown path.
        string[] memory two = new string[](2);
        two[0] = "widget.js";
        two[1] = "extra";
        (uint16 code, string memory body, App.KeyValue[] memory hdr) = app.request(two, params);
        assertEq(code, 404);
        assertEq(body, "");
        assertEq(hdr.length, 0);

        // And a longer path whose first segment is the widget's name is not the root either.
        two[0] = "index.html";
        two[1] = "widget.js";
        (code, body,) = app.request(two, params);
        assertEq(code, 404, "a two-segment index.html is not the root");
    }

    /// @notice The two document setters and `lock()` log what they did. `App`'s deploy runbook
    /// reads progress from these events, so an emission removed in silence is a deploy nobody can
    /// follow.
    /// @dev Found by `rake`'s m05-t01b campaign as one `[CR]` survivor per emission, the suite
    /// holding no assertion on any of them. The counts and the flag in the arguments are asserted,
    /// not just the topic.
    function test_documentMutatorsEmitTheirCounts() public {
        address[] memory ptrs = new address[](2);
        ptrs[0] = SSTORE2.write("<!DOCTYPE html><p>a</p>");
        ptrs[1] = SSTORE2.write("<p>b</p>");
        address[] memory widgetPtrs = new address[](1);
        widgetPtrs[0] = SSTORE2.write("(function(){})();");
        vm.startPrank(owner);

        // setChunks — the length of the list it was handed, and the flag it was handed.
        vm.expectEmit(false, false, false, true, address(app));
        emit App.ChunksSet(2, true);
        app.setChunks(ptrs, true);

        // setWidgetChunks — the length of the list it was handed.
        vm.expectEmit(false, false, false, true, address(app));
        emit App.WidgetChunksSet(1);
        app.setWidgetChunks(widgetPtrs);

        // lock — the one-way door announces itself.
        vm.expectEmit(false, false, false, true, address(app));
        emit App.AppLocked();
        app.lock();

        vm.stopPrank();
        assertTrue(app.locked());
        assertEq(app.chunkCount(), 2);
        assertEq(app.widgetChunkCount(), 1);
    }
}
