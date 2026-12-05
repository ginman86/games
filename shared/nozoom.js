// Stops the page being zoomed or scrolled by accident on an iPad. Safari
// ignores the usual "no zooming" setting, so pinches are refused here. The
// stylesheets also set touch-action so a double tap does not zoom.

for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
// Two fingers down is the start of a pinch.
document.addEventListener('touchmove', (e) => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
