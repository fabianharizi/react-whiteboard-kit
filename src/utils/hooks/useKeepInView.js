import { useEffect, useRef } from "react";
import { panIntoView, visibleRect } from "../methods/viewport";

// Keeps the element being edited where you can see it while the on-screen
// keyboard is up.
//
// The keyboard covers the bottom of the page, and nothing used to react: edit
// a text box near the bottom of a phone screen and you typed blind behind the
// keyboard. The page can't scroll it into view (the board doesn't scroll), so
// the CAMERA pans instead, by the smallest amount that brings the element into
// the part of the screen the keyboard leaves (see panIntoView).
//
// It reacts to the visual viewport changing, which is what the keyboard
// opening, closing or resizing looks like from a page, plus once when the
// session opens. Only while a session is live, and only by panning: nothing
// here zooms, and when the keyboard closes the camera stays where it is rather
// than jumping back, which would lose the user's place.
//
// Platforms differ in how they show the keyboard: Android shrinks the visual
// viewport, iOS may shift it instead. Both are just "the visible rect moved",
// so the one rule covers both.

export default function useKeepInView(boardRef, editingUuid, panBy) {
  // panBy is rebuilt every render; the listener isn't.
  const pan = useRef(panBy);
  useEffect(() => { pan.current = panBy; });

  useEffect(() => {
    if (!editingUuid || typeof window === "undefined") return;

    const reveal = () => {
      const node = boardRef.current?.querySelector(`[data-uuid="${CSS.escape(editingUuid)}"]`);
      if (!node) return;
      const { dx, dy } = panIntoView(node.getBoundingClientRect(), visibleRect());
      if (dx || dy) pan.current(dx, dy);
    };

    // The session opening on a desktop (or with a hardware keyboard) is the
    // same check, and normally a no-op: the element was just double-clicked,
    // so it's on screen. A frame's delay lets the editor mount first.
    const frame = requestAnimationFrame(reveal);

    const vv = window.visualViewport;
    vv?.addEventListener("resize", reveal);
    vv?.addEventListener("scroll", reveal);
    return () => {
      cancelAnimationFrame(frame);
      vv?.removeEventListener("resize", reveal);
      vv?.removeEventListener("scroll", reveal);
    };
  }, [boardRef, editingUuid]);
}
