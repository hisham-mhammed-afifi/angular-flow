---
'@heshorg/angular-flow': patch
---

A delete key that removes the selection now cancels its default action. Backspace is "history back" in some browsers (WebKit on Windows), which left the page when a selected node was deleted with it.
