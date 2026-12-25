// `import "react-whiteboard-kit/style.css"` is a side-effect import with no
// bindings. Recent TypeScript checks that such a path resolves to something it
// can type, so without this file the documented import line is an error in any
// project that doesn't already declare `*.css` (e.g. via vite/client).
export {};
