---
'@heshorg/angular-flow': patch
---

Fix a node click being treated as a drag when the pointer moves by a sub-pixel amount (zoomed or high-DPI screens): the click slop is now 2 px, so the node is selected and `(nodeClick)` fires.
