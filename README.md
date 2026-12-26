# Annota Reader

An empty reading app. It opens a library file that you choose, keeps its own copy on your device, and works without the internet. There are no books in it.

It speaks to one address, api.github.com, and only when the library file you open names a private GitHub project of your own and carries the key and the token for it. Then your marks, notes, tags and claims go to that project and come back from it, encrypted on your device before they leave (AES-256-GCM). The key is never sent. The texts of books are never sent. Without such a file it sends nothing.

The whole app is one page, `index.html`; `sw.js` holds the same page again, for opening without the internet.

The typefaces are Literata and Atkinson Hyperlegible, both under the SIL Open Font License (in fonts/).
